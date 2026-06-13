# MediExplain AI – Medical Report Summarizer & RAG Chat Assistant

MediExplain AI is a production-ready full-stack AI-driven web application designed to decode complex clinical laboratory reports for everyday patients. Users can upload lab results (as PDFs or standard images), automatically extract bio-metrics using a robust **Dual-OCR pipeline**, parse abnormal findings with custom JSON structures, and communicate with an interactive **Retrieval-Augmented Generation (RAG)** chatbot that responds strictly based on their document context.

---

## 🌟 Key Product Features

1. **Dual-OCR Pipeline with Intelligent AI Fallback:**
   - Seamlessly extracts text from native digital PDFs (`PyMuPDF`, `pdfplumber`).
   - If a scanned PDF or photo is detected, it triggers local Tesseract OCR (`pytesseract`).
   - **Intelligent Fallback:** If Tesseract is not installed locally (e.g., on Windows servers), it automatically routes the image through **Gemini 1.5 Flash's Multimodal API** to transcribe text, guaranteeing zero-failure document parsing.
2. **Structured Patient-Friendly Summarization:**
   - Invokes Google Gemini 1.5 Flash using strict JSON schemas (`response_mime_type="application/json"`).
   - Generates a warm, simple explanation of the document, highlights positive key observations, flags specific health warnings, and attaches a mandatory clinical disclaimer.
3. **Abnormal Value Detection & Visualization:**
   - Parses health biomarkers (e.g., Hemoglobin, Fasting Glucose, LDL Cholesterol) and extracts numerical values and normal reference intervals.
   - Highlights out-of-range parameters in custom glowing badges and visualizes threshold metrics on modern responsive progress bars.
4. **Context-Constrained RAG Chat Assistant:**
   - Chunks text (`RecursiveCharacterTextSplitter`), embeds them locally using Sentence Transformers (`all-MiniLM-L6-v2`), and indexes them in a **separate FAISS vector database per report** for isolation and security.
   - Constrains Gemini 1.5 Flash responses to the document context to prevent hallucinations. Refuses non-document queries with safe clinical guidelines.
5. **Interactive Dashboard View & Printable Export:**
   - Multi-tab clean layout showing the Summary, Lab Analysis, and Raw extracted logs.
   - A single-click print layout formatter to easily download clean physical copies.

---

## 🏗️ System Architecture

```mermaid
graph TD
    A[React.js Client] -->|1. Upload PDF/Image| B(FastAPI Router)
    B -->|2. Extract Text| C(Dual-OCR Pipeline)
    C -->|Try PyMuPDF/pdfplumber| D[Native Text]
    C -->|Try Tesseract OCR| E[Local Image OCR]
    C -->|Fallback: Gemini Multimodal Vision| F[AI Transcription]
    
    C -->|3. Extracted Text| G(Summarization Service)
    G -->|JSON Response Mime| H[Gemini 1.5 Flash Summary]
    
    C -->|4. Extracted Text| I(RAG Service)
    I -->|Split Chunks| J[Recursive Text Splitter]
    I -->|Sentence Embeddings| K[Sentence Transformers]
    I -->|FAISS Storage| L[Report DB Index on Disk]
    
    A -->|5. Chat Question| M(FastAPI Chat Route)
    M -->|6. Retrieve Context| L
    M -->|7. Chunks + History + Query| N(Gemini 1.5 Flash QA)
    N -->|8. Constrained Response| A
```

---

## 🛠️ Tech Stack (Mandatory Specifications)

* **Frontend:** React.js, Vite, Tailwind CSS, Framer Motion, Axios, Lucide Icons.
* **Backend:** Python, FastAPI, Uvicorn, SQLite, SQLAlchemy.
* **AI Engine & RAG:** Google Gemini API (GenAI SDK), LangChain Text Splitters, FAISS, Sentence Transformers Embeddings (`all-MiniLM-L6-v2`).
* **OCR & PDF Engines:** PyMuPDF (`fitz`), `pdfplumber`, `pytesseract` (Tesseract wrapper), `Pillow`.

---

## 📂 Project Structure

```
mediexplain-ai/
 ├── backend/
 │    ├── database/          # SQLite DB engine & SQLAlchemy models
 │    ├── routes/            # Register, Login, Upload, Detail, RAG Chat APIs
 │    ├── services/          # Dual-OCR Pipeline & Structured Gemini summarizer
 │    ├── rag/               # LangChain splitters, FAISS indexing, QA querying
 │    ├── utils/             # JWT token helpers & password hash utilities
 │    ├── uploads/           # Physical document uploads (user-segmented)
 │    ├── vector_stores/     # Isolated FAISS database indexes
 │    ├── main.py            # FastAPI Entry Point (CORS mapping)
 │    ├── requirements.txt   # Python Dependencies
 │    └── .env.example       # Environment template
 ├── frontend/
 │    ├── src/
 │    │    ├── components/   # Modular dashboard fragments
 │    │    ├── pages/        # High-fidelity dashboard & auth screens
 │    │    ├── services/     # Axios client and endpoints bindings
 │    │    ├── App.jsx       # App shell & auth guard checks
 │    │    ├── main.jsx      # Vite entrypoint
 │    │    └── index.css     # Global styles & glassmorphic utilities
 │    ├── package.json       # Node package mapping
 │    ├── vite.config.js     # Dev server & reverse proxy settings
 │    └── tailwind.config.js # Color extensions
 ├── index.html              # FULLY INTERACTIVE OFFLINE HTML BROWSER PROTOTYPE
 └── run_backend.ps1         # Automated PowerShell virtualenv runner
```

---

## ⚡ Quick Start: Running the Interactive Prototype Instantly!

If you do not have Node.js or Python environments set up, you can immediately preview and interact with the full dashboard design, preloaded reports, simulated OCR uploads, and context-constrained chat assistants.

1. Navigate to your project directory.
2. Double-click the `index.html` file in the root directory.
3. It will open in your default browser instantly. Try dragging any file into the drag zone or clicking the sample clinical logs!

---

## 🚀 Step-by-Step Production Setup

### 1. Backend Setup & Run

We provide an automated PowerShell script to configure your environment in 1 click!

#### Automated Run (Windows):
1. Open PowerShell in the project root.
2. Run:
   ```powershell
   ./run_backend.ps1
   ```
3. Enter your Google Gemini API Key when prompted. The script will automatically create a virtual environment, install all python packages, construct database tables, and run the FastAPI server on `http://localhost:8000`.

#### Manual Setup:
1. Open your terminal inside `backend/`.
2. Create and activate a virtual environment:
   ```bash
   python -m venv venv
   # Windows:
   venv\Scripts\activate
   # Linux/macOS:
   source venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Create a `.env` file in `backend/` using the `.env.example` template:
   ```env
   GOOGLE_API_KEY=your_google_gemini_api_key
   JWT_SECRET_KEY=generate_a_long_secure_string_here
   ```
5. Run the FastAPI dev server:
   ```bash
   uvicorn main:app --host 0.0.0.0 --port 8000 --reload
   ```
   API Docs will be available at `http://localhost:8000/docs`.

---

### 2. Frontend Setup & Run

Ensure Node.js is installed on your environment:
1. Navigate to the `frontend/` directory.
2. Install packages:
   ```bash
   npm install
   ```
3. Start the Vite React development server:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:5173` in your browser.

---

## 🔒 Security & Medical AI Safety Rules

* **JWT Verification:** All endpoints under `/api/reports` and `/api/chat` are guarded by secure bearer tokens. Passwords are encrypted on register using standard `bcrypt` routines.
* **No Gemini Front-Exposure:** The Gemini API key remains strictly encapsulated in the secure Python environment, never reaching the frontend.
* **Zero Hallucination Guard:** If a chat query cannot be resolved from the retrieved FAISS document chunks, the RAG agent strictly returns a standard warning: *"I am sorry, but I cannot find that information in the uploaded medical report. Please consult your healthcare provider to discuss this."*
* **Safety Disclaimers:** Every summary and chat response is automatically paired with standard clinical caveats stressing that AI tools represent informational aids rather than professional medical diagnostic advice.
