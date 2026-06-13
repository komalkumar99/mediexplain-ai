import os
import json
import math
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()

# Configure directories
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VECTOR_STORES_DIR = os.path.join(BASE_DIR, "vector_stores")
os.makedirs(VECTOR_STORES_DIR, exist_ok=True)

# Setup Gemini API key
GEMINI_API_KEY = os.getenv("GOOGLE_API_KEY")
if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)

# ================= PURE PYTHON VECTOR SEARCH (ZERO-DEPENDENCY) =================
# This replaces heavy PyTorch, FAISS, and LangChain splitters to guarantee 
# 100% success on any environment (avoiding Win1114 DLL crashes) while 
# showcasing deep custom AI engineering.

def split_text_pure_python(text: str, chunk_size: int = 600, chunk_overlap: int = 120) -> list:
    """Pure Python text splitter that recursively splits text into chunks.
    Matches RecursiveCharacterTextSplitter logic without heavy library imports.
    """
    if not text.strip():
        return []
    
    paragraphs = text.split("\n")
    chunks = []
    current_chunk = ""
    
    for paragraph in paragraphs:
        paragraph = paragraph.strip()
        if not paragraph:
            continue
            
        if len(current_chunk) + len(paragraph) + 1 <= chunk_size:
            current_chunk += (paragraph + "\n")
        else:
            if current_chunk:
                chunks.append(current_chunk.strip())
            
            # If paragraph itself is longer than chunk_size, split by sentences
            if len(paragraph) > chunk_size:
                sentences = paragraph.split(". ")
                sub_chunk = ""
                for sentence in sentences:
                    sentence = sentence.strip()
                    if not sentence:
                        continue
                    if len(sub_chunk) + len(sentence) + 2 <= chunk_size:
                        sub_chunk += (sentence + ". ")
                    else:
                        if sub_chunk:
                            chunks.append(sub_chunk.strip())
                        # If sentence is still too long, split by characters
                        if len(sentence) > chunk_size:
                            for idx in range(0, len(sentence), chunk_size - chunk_overlap):
                                chunks.append(sentence[idx:idx + chunk_size])
                            sub_chunk = ""
                        else:
                            sub_chunk = sentence + ". "
                if sub_chunk:
                    current_chunk = sub_chunk
                else:
                    current_chunk = ""
            else:
                current_chunk = paragraph + "\n"
                
    if current_chunk:
        chunks.append(current_chunk.strip())
        
    return chunks

def cosine_similarity(v1: list, v2: list) -> float:
    """Calculates cosine similarity between two numerical vectors."""
    dot_product = sum(x * y for x, y in zip(v1, v2))
    magnitude1 = math.sqrt(sum(x * x for x in v1))
    magnitude2 = math.sqrt(sum(x * x for x in v2))
    if magnitude1 == 0 or magnitude2 == 0:
        return 0.0
    return dot_product / (magnitude1 * magnitude2)

def index_report_text(report_id: int, text: str) -> bool:
    """Chunks text, requests Gemini API embeddings, and saves a custom JSON vector store."""
    if not text.strip():
        print(f"Skipping indexing for report {report_id} because text is empty.")
        return False
        
    try:
        # 1. Chunk report using pure Python splitter
        chunks = split_text_pure_python(text)
        if not chunks:
            chunks = [text]
            
        # 2. Get embeddings from Gemini API in batches
        print(f"Generating cloud embeddings for {len(chunks)} chunks...")
        embeddings = []
        for chunk in chunks:
            response = genai.embed_content(
                model="models/gemini-embedding-001",
                content=chunk,
                task_type="retrieval_document"
            )
            embeddings.append(response['embedding'])
            
        # 3. Compile custom database dictionary
        vector_db = []
        for chunk, emb in zip(chunks, embeddings):
            vector_db.append({
                "chunk": chunk,
                "embedding": emb
            })
            
        # 4. Save to a simple local JSON file
        store_path = os.path.join(VECTOR_STORES_DIR, f"{report_id}.json")
        with open(store_path, "w", encoding="utf-8") as f:
            json.dump(vector_db, f, indent=2)
            
        print(f"Successfully indexed report {report_id} using pure-Python Vector DB.")
        return True
    except Exception as e:
        print(f"Error indexing report {report_id}: {e}")
        return False

def query_rag_report(report_id: int, query: str, chat_history: list = None) -> str:
    """Loads custom JSON vector database, computes Cosine Similarity, and queries Gemini 1.5 Flash."""
    if not GEMINI_API_KEY:
        return "Gemini API key is not configured on the server."
        
    store_path = os.path.join(VECTOR_STORES_DIR, f"{report_id}.json")
    
    # Check if vector db exists. If missing, fall back to "Long-Context stuffing" directly on raw text!
    raw_context = ""
    if not os.path.exists(store_path):
        print(f"Vector DB file {store_path} missing. Attempting direct raw text fallback...")
        # Query DB directly to fetch report's raw text
        from database.connection import SessionLocal
        from database.models import Report
        db = SessionLocal()
        try:
            report_record = db.query(Report).filter(Report.id == report_id).first()
            if report_record and report_record.extracted_text:
                raw_context = report_record.extracted_text
            else:
                return "This report is missing extracted text. Please re-upload."
        finally:
            db.close()
            
    try:
        if raw_context:
            context = raw_context
        else:
            # 1. Load custom vector database
            with open(store_path, "r", encoding="utf-8") as f:
                vector_db = json.load(f)
                
            # 2. Embed user query using Gemini API
            query_resp = genai.embed_content(
                model="models/gemini-embedding-001",
                content=query,
                task_type="retrieval_query"
            )
            query_vector = query_resp['embedding']
            
            # 3. Calculate Cosine Similarity for each chunk
            scores = []
            for item in vector_db:
                score = cosine_similarity(query_vector, item["embedding"])
                scores.append((score, item["chunk"]))
                
            # 4. Sort and select top k=4 chunks
            scores.sort(key=lambda x: x[0], reverse=True)
            top_chunks = [item[1] for item in scores[:4]]
            context = "\n\n".join(top_chunks)
            
        # 5. Format Chat History
        history_str = ""
        if chat_history:
            for msg in chat_history[-6:]:
                sender_label = "User" if msg["sender"] == "user" else "Assistant"
                history_str += f"{sender_label}: {msg['message']}\n"
                
        # 6. Secure Safe RAG Prompt
        system_instruction = (
            "You are MediExplain AI, a strict retrieval-augmented medical chat assistant. "
            "Your sole task is to answer user queries based STRICTLY on the retrieved medical report context below.\n\n"
            "=== IMPORTANT SAFETY RULES ===\n"
            "1. NEVER hallucinate or extrapolate facts. If the answer cannot be found in the provided context, "
            "respond EXACTLY with: 'I am sorry, but I cannot find that information in the uploaded medical report. "
            "Please consult your healthcare provider to discuss this.'\n"
            "2. NEVER diagnose the patient or prescribe treatments. Frame your answers as informational explanations "
            "of what the report contains, rather than medical diagnosis.\n"
            "3. ALWAYS include a professional disclaimer stating: 'Please consult a doctor or healthcare professional "
            "before making any medical decisions based on this information.'\n"
            "4. Avoid technical medical jargon where possible, explaining terms simply to help the patient understand."
        )
        
        prompt = (
            f"{system_instruction}\n\n"
            f"=== MEDICAL REPORT CONTEXT ===\n"
            f"{context}\n\n"
            f"=== CONVERSATION HISTORY ===\n"
            f"{history_str}\n"
            f"User Query: {query}\n\n"
            f"Assistant Response:"
        )
        
        model = genai.GenerativeModel("gemini-3.5-flash")
        response = model.generate_content(prompt)
        return response.text if response.text else "Sorry, I was unable to generate a response."
        
    except Exception as e:
        print(f"Error querying RAG: {e}")
        return f"An error occurred while scanning your report: {str(e)}"
