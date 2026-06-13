# PowerShell runner script for MediExplain AI FastAPI backend
# Run this script to easily setup the virtual environment and run the backend.

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   MediExplain AI - FastAPI Backend Automated Runner" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

# Navigate to backend directory
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -Path "$ScriptDir\backend"

# Step 1: Create Virtual Environment if it doesn't exist
if (-not (Test-Path "venv")) {
    Write-Host "[1/3] Creating Python Virtual Environment (venv)..." -ForegroundColor Yellow
    python -m venv venv
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Error creating virtual environment. Please ensure Python 3 is installed." -ForegroundColor Red
        Exit
    }
    Write-Host "Virtual environment created successfully!" -ForegroundColor Green
} else {
    Write-Host "[1/3] Virtual environment already exists." -ForegroundColor Green
}

# Step 2: Install dependencies
Write-Host "[2/3] Activating virtual environment & installing dependencies..." -ForegroundColor Yellow
& "venv\Scripts\pip" install -r requirements.txt
if ($LASTEXITCODE -ne 0) {
    Write-Host "Error installing Python packages. Please check your internet connection." -ForegroundColor Red
    Exit
}
Write-Host "Dependencies verified and installed successfully!" -ForegroundColor Green

# Step 3: Handle environment configuration
if (-not (Test-Path ".env")) {
    Write-Host "[3/3] Setting up environment configurations..." -ForegroundColor Yellow
    $GeminiKey = Read-Host "Please enter your Google Gemini API Key"
    if ([string]::IsNullOrEmpty($GeminiKey)) {
        Write-Host "Warning: No API Key entered. Summary & Chat assistant features will require GOOGLE_API_KEY to be set in backend/.env" -ForegroundColor Yellow
    }
    
    # Create the .env file
    $EnvContent = @"
# Google Gemini API Key - MANDATORY for summaries and chatbot
GOOGLE_API_KEY=$GeminiKey

# JWT Secret Key - Set a long random string for production security
JWT_SECRET_KEY=mediexplain_ai_super_secret_key_change_me_in_production_1234567890

# Server Port
PORT=8000
"@
    Set-Content -Path ".env" -Value $EnvContent
    Write-Host "Configuration saved to backend/.env file!" -ForegroundColor Green
} else {
    Write-Host "[3/3] backend/.env file already exists. Configuration loaded." -ForegroundColor Green
}

# Run FastAPI application
Write-Host ""
Write-Host "==========================================================" -ForegroundColor Green
Write-Host " Starting FastAPI Application on http://localhost:8000" -ForegroundColor Green
Write-Host " API Docs available at http://localhost:8000/docs" -ForegroundColor Green
Write-Host " Press Ctrl+C to terminate the server session." -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
Write-Host ""

& "venv\Scripts\uvicorn" main:app --host 0.0.0.0 --port 8000 --reload
