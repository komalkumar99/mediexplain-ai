import os
import io
import fitz  # PyMuPDF
import pdfplumber
from PIL import Image
import pytesseract
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()

# Setup Gemini API key
GEMINI_API_KEY = os.getenv("GOOGLE_API_KEY")
if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)

def extract_text_from_pdf_native(pdf_path: str) -> str:
    """Attempts to extract native text using PyMuPDF and pdfplumber."""
    extracted_text = ""
    
    # Try pdfplumber first for better table extraction
    try:
        with pdfplumber.open(pdf_path) as pdf:
            for page in pdf.pages:
                page_text = page.extract_text()
                if page_text:
                    extracted_text += page_text + "\n"
    except Exception as e:
        print(f"pdfplumber extraction failed: {e}. Trying PyMuPDF.")
        
    # If pdfplumber extracted nothing or failed, fallback to PyMuPDF
    if not extracted_text.strip():
        try:
            doc = fitz.open(pdf_path)
            for page in doc:
                page_text = page.get_text()
                if page_text:
                    extracted_text += page_text + "\n"
        except Exception as e:
            print(f"PyMuPDF extraction failed: {e}")
            
    return extracted_text.strip()

def transcribe_image_with_gemini(pil_image: Image.Image) -> str:
    """Uses Gemini 3.5 Flash multimodal vision API as an intelligent OCR fallback."""
    if not GEMINI_API_KEY:
        raise ValueError("Google API Key not configured for Gemini Fallback OCR")
        
    model = genai.GenerativeModel("gemini-3.5-flash")
    prompt = (
        "You are an expert OCR system. Extract all text, tabular data, "
        "medical lab metrics, reference ranges, and prescriptions from this "
        "medical report image. Transcribe it exactly as it appears. Keep it "
        "structured, preserving tables, headers, and values."
    )
    
    # Call Gemini model passing both PIL image and prompt
    response = model.generate_content([prompt, pil_image])
    return response.text if response.text else ""

def extract_text_from_image(image_path: str) -> str:
    """Extracts text from a single image using Tesseract OCR, falling back to Gemini Vision."""
    try:
        img = Image.open(image_path)
        # Try local pytesseract OCR
        text = pytesseract.image_to_string(img)
        if text.strip():
            return text
        else:
            raise Exception("Tesseract returned empty string")
    except Exception as e:
        print(f"Tesseract OCR failed: {e}. Falling back to Gemini 1.5 Flash Vision OCR.")
        try:
            img = Image.open(image_path)
            return transcribe_image_with_gemini(img)
        except Exception as gemini_err:
            print(f"Gemini OCR Fallback failed: {gemini_err}")
            return f"[OCR Error: Could not extract text from image. Details: {gemini_err}]"

def extract_text_from_scanned_pdf(pdf_path: str) -> str:
    """Converts scanned PDF pages to images and runs OCR on each page."""
    extracted_text = ""
    try:
        doc = fitz.open(pdf_path)
        for i, page in enumerate(doc):
            print(f"Processing page {i+1} as scanned image...")
            # Render page to a high-resolution pixmap (dpi=200)
            pix = page.get_pixmap(matrix=fitz.Matrix(2, 2))
            img_data = pix.tobytes("png")
            img = Image.open(io.BytesIO(img_data))
            
            # Try Pytesseract
            try:
                page_text = pytesseract.image_to_string(img)
            except Exception:
                page_text = ""
                
            # If pytesseract is empty or not installed, fallback to Gemini
            if not page_text.strip():
                print(f"Tesseract failed on page {i+1}. Using Gemini fallback.")
                try:
                    page_text = transcribe_image_with_gemini(img)
                except Exception as e:
                    print(f"Gemini Vision failed on page {i+1}: {e}")
                    page_text = f"[OCR Page {i+1} Failed]"
            
            extracted_text += f"\n--- Page {i+1} ---\n{page_text}\n"
    except Exception as e:
        print(f"Scanned PDF extraction failed entirely: {e}")
        
    return extracted_text

def extract_text_pipeline(file_path: str) -> str:
    """Main pipeline for extracting text from any supported file type (PDF/JPG/PNG)."""
    _, ext = os.path.splitext(file_path.lower())
    
    if ext in [".pdf"]:
        print("Extracting text from PDF...")
        text = extract_text_from_pdf_native(file_path)
        
        # If native PDF extraction extracted less than 100 characters, it's likely scanned
        if len(text.strip()) < 100:
            print("Native text extraction yielded minimal text. Re-attempting as scanned PDF...")
            text = extract_text_from_scanned_pdf(file_path)
        return text
    elif ext in [".jpg", ".jpeg", ".png", ".bmp"]:
        print("Extracting text from Image...")
        return extract_text_from_image(file_path)
    else:
        raise ValueError(f"Unsupported file format: {ext}")
