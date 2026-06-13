import os
import shutil
import json
from typing import List
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from sqlalchemy.orm import Session
from datetime import datetime
from pydantic import BaseModel
from database.connection import get_db
from database.models import Report, ChatMessage, User
from routes.auth import get_current_user
from services.ocr_pipeline import extract_text_pipeline
from services.summarizer import summarize_medical_report
from rag.rag_service import index_report_text, query_rag_report

router = APIRouter(prefix="/reports", tags=["reports"])

# Configure directories
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UPLOADS_DIR = os.path.join(BASE_DIR, "uploads")
os.makedirs(UPLOADS_DIR, exist_ok=True)

# Pydantic schemas
class ChatRequest(BaseModel):
    report_id: int
    message: str

class MessageResponse(BaseModel):
    id: int
    sender: str
    message: str
    created_at: datetime

class ReportResponse(BaseModel):
    id: int
    filename: str
    created_at: datetime

    class Config:
        from_attributes = True

class ReportDetailResponse(BaseModel):
    id: int
    filename: str
    extracted_text: str
    summary_json: dict
    created_at: str
    chat_history: List[dict]

    class Config:
        from_attributes = True

@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_report(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # Validate file extension
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in [".pdf", ".png", ".jpg", ".jpeg", ".bmp"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file type. Please upload a PDF or an Image (PNG, JPG, JPEG, BMP)."
        )
        
    # Ensure uploads directory exists
    user_uploads_dir = os.path.join(UPLOADS_DIR, str(current_user.id))
    os.makedirs(user_uploads_dir, exist_ok=True)
    
    file_path = os.path.join(user_uploads_dir, file.filename)
    
    # Save file locally
    try:
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to save file: {e}"
        )
        
    # 1. OCR text extraction
    try:
        extracted_text = extract_text_pipeline(file_path)
    except Exception as e:
        # Cleanup file if failed
        if os.path.exists(file_path):
            os.remove(file_path)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to extract text from document: {e}"
        )
        
    # 2. Generate structured summary using Gemini
    try:
        summary_dict = summarize_medical_report(extracted_text)
        summary_json_str = json.dumps(summary_dict)
    except Exception as e:
        summary_json_str = json.dumps({
            "summary": "Report uploaded. Summarization encountered an error.",
            "key_findings": [],
            "abnormal_values": [],
            "concerns": [],
            "disclaimer": "AI generation error."
        })
        
    # 3. Save to database
    db_report = Report(
        user_id=current_user.id,
        filename=file.filename,
        file_path=file_path,
        extracted_text=extracted_text,
        summary_json=summary_json_str
    )
    db.add(db_report)
    db.commit()
    db.refresh(db_report)
    
    # 4. Vector index creation in background/sync for RAG
    index_report_text(db_report.id, extracted_text)
    
    return {
        "id": db_report.id,
        "filename": db_report.filename,
        "summary": summary_dict
    }

@router.get("", response_model=List[ReportResponse])
def get_reports(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    reports = db.query(Report).filter(Report.user_id == current_user.id).order_by(Report.created_at.desc()).all()
    return reports

@router.get("/{report_id}", response_model=ReportDetailResponse)
def get_report_detail(
    report_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    report = db.query(Report).filter(Report.id == report_id, Report.user_id == current_user.id).first()
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report not found"
        )
        
    # Parse summary JSON
    try:
        summary_dict = json.loads(report.summary_json)
    except Exception:
        summary_dict = {}
        
    # Get chat history
    chat_msgs = db.query(ChatMessage).filter(ChatMessage.report_id == report_id).order_by(ChatMessage.created_at.asc()).all()
    chat_history = [
        {"sender": msg.sender, "message": msg.message, "created_at": msg.created_at.isoformat()}
        for msg in chat_msgs
    ]
    
    return {
        "id": report.id,
        "filename": report.filename,
        "extracted_text": report.extracted_text or "",
        "summary_json": summary_dict,
        "created_at": report.created_at.isoformat(),
        "chat_history": chat_history
    }

@router.delete("/{report_id}", status_code=status.HTTP_200_OK)
def delete_report(
    report_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    report = db.query(Report).filter(Report.id == report_id, Report.user_id == current_user.id).first()
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report not found"
        )
        
    # Delete physical file
    if os.path.exists(report.file_path):
        try:
            os.remove(report.file_path)
        except Exception as e:
            print(f"Error removing physical report file: {e}")
            
    # Delete FAISS vector store folder
    vector_store_path = os.path.join(BASE_DIR, "vector_stores", str(report_id))
    if os.path.exists(vector_store_path):
        try:
            shutil.rmtree(vector_store_path)
        except Exception as e:
            print(f"Error deleting vector store folder: {e}")
            
    db.delete(report)
    db.commit()
    return {"detail": "Report deleted successfully"}

@router.post("/chat", status_code=status.HTTP_200_OK)
def chat_with_assistant(
    request: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # Verify report ownership
    report = db.query(Report).filter(Report.id == request.report_id, Report.user_id == current_user.id).first()
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report not found or access denied."
        )
        
    # Fetch chat history for this report
    chat_msgs = db.query(ChatMessage).filter(ChatMessage.report_id == request.report_id).order_by(ChatMessage.created_at.asc()).all()
    history = [{"sender": msg.sender, "message": msg.message} for msg in chat_msgs]
    
    # 1. Execute RAG query
    response_text = query_rag_report(request.report_id, request.message, chat_history=history)
    
    # 2. Save both user message and AI response to db
    user_msg = ChatMessage(report_id=request.report_id, sender="user", message=request.message)
    ai_msg = ChatMessage(report_id=request.report_id, sender="ai", message=response_text)
    
    db.add(user_msg)
    db.add(ai_msg)
    db.commit()
    
    return {
        "reply": response_text
    }
