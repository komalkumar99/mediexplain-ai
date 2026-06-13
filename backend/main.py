import os
import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database.connection import engine, Base
from routes import auth, reports

# Initialize all database tables on start
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="MediExplain AI API",
    description="Medical Report Summarizer & RAG Chat Assistant Backend",
    version="1.0.0"
)

# Set up CORS middleware to allow cross-origin requests from React frontend
# In development, we allow all origins, in production we can bind to specific hosts
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allows standard local frontend or vercel domains
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(auth.router, prefix="/api")
app.include_router(reports.router, prefix="/api")

@app.get("/")
def read_root():
    return {
        "status": "healthy",
        "service": "MediExplain AI API",
        "message": "Welcome! Use /docs for API documentation."
    }

if __name__ == "__main__":
    # Start the server locally
    # Port is set to 8000
    port = int(os.getenv("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
