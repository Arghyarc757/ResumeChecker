from fastapi import FastAPI, APIRouter, UploadFile, File, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, timezone
import asyncio
from emergentintegrations.llm.chat import LlmChat, UserMessage
import PyPDF2
import io
import re

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Create the main app
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# In-memory storage (session-based)
class SessionStorage:
    def __init__(self):
        self.resume_text: Optional[str] = None
        self.jobs: List[dict] = []
    
    def set_resume(self, text: str):
        self.resume_text = text
    
    def get_resume(self) -> Optional[str]:
        return self.resume_text
    
    def add_job(self, job: dict):
        self.jobs.append(job)
    
    def get_all_jobs(self) -> List[dict]:
        return self.jobs
    
    def delete_job(self, job_id: str):
        self.jobs = [job for job in self.jobs if job['id'] != job_id]
    
    def clear_all(self):
        self.resume_text = None
        self.jobs = []

storage = SessionStorage()

# Define Models
class ResumeText(BaseModel):
    text: str

class JobLink(BaseModel):
    url: str
    title: Optional[str] = None

class JobResponse(BaseModel):
    id: str
    url: str
    title: Optional[str]
    category: str  # "good_fit", "minor_tweak", "major_revamp"
    analysis: str
    timestamp: str

# Helper function to extract text from PDF
def extract_text_from_pdf(file_content: bytes) -> str:
    try:
        pdf_file = io.BytesIO(file_content)
        pdf_reader = PyPDF2.PdfReader(pdf_file)
        text = ""
        for page in pdf_reader.pages:
            text += page.extract_text()
        return text
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to read PDF: {str(e)}")

# LLM Analysis function
async def analyze_job_fit(resume: str, job_url: str, job_title: Optional[str]) -> dict:
    try:
        # Initialize LLM chat
        chat = LlmChat(
            api_key=os.environ.get('EMERGENT_LLM_KEY'),
            session_id=f"job-analysis-{uuid.uuid4()}",
            system_message="You are an expert career counselor and resume analyzer. Analyze job postings against resumes and provide honest, actionable feedback."
        ).with_model("openai", "gpt-4o-mini")
        
        # Create analysis prompt
        prompt = f"""
        Analyze the following job opening against the candidate's resume:
        
        Job URL: {job_url}
        Job Title: {job_title or 'Not provided'}
        
        Resume:
        {resume}
        
        Based on the job URL and title, categorize this opportunity into ONE of these categories:
        1. GOOD_FIT: The resume matches well with the job requirements
        2. MINOR_TWEAK: The resume needs small adjustments (add specific skills, reword experience)
        3. MAJOR_REVAMP: The resume needs significant changes or lacks core requirements
        
        Provide your response in this EXACT format:
        CATEGORY: [GOOD_FIT/MINOR_TWEAK/MAJOR_REVAMP]
        ANALYSIS: [Your detailed analysis explaining why and what changes are needed if any]
        """
        
        user_message = UserMessage(text=prompt)
        response = await chat.send_message(user_message)
        
        # Parse response
        category_match = re.search(r'CATEGORY:\s*(GOOD_FIT|MINOR_TWEAK|MAJOR_REVAMP)', response, re.IGNORECASE)
        analysis_match = re.search(r'ANALYSIS:\s*(.+)', response, re.DOTALL | re.IGNORECASE)
        
        category = category_match.group(1).lower() if category_match else "minor_tweak"
        analysis = analysis_match.group(1).strip() if analysis_match else response
        
        return {
            "category": category,
            "analysis": analysis
        }
    except Exception as e:
        logging.error(f"LLM analysis failed: {str(e)}")
        return {
            "category": "minor_tweak",
            "analysis": f"Analysis pending. Please try again. Error: {str(e)}"
        }

# Routes
@api_router.get("/")
async def root():
    return {"message": "Job Resume Analyzer API"}

@api_router.post("/resume/text")
async def save_resume_text(resume: ResumeText):
    if not resume.text.strip():
        raise HTTPException(status_code=400, detail="Resume text cannot be empty")
    storage.set_resume(resume.text)
    return {"message": "Resume saved successfully", "length": len(resume.text)}

@api_router.post("/resume/upload")
async def upload_resume(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided")
    
    # Check file type
    if file.filename.endswith('.pdf'):
        content = await file.read()
        text = extract_text_from_pdf(content)
    elif file.filename.endswith(('.txt', '.docx')):
        content = await file.read()
        text = content.decode('utf-8', errors='ignore')
    else:
        raise HTTPException(status_code=400, detail="Unsupported file type. Please upload PDF or TXT file")
    
    storage.set_resume(text)
    return {"message": "Resume uploaded successfully", "filename": file.filename, "length": len(text)}

@api_router.get("/resume")
async def get_resume():
    resume = storage.get_resume()
    if not resume:
        raise HTTPException(status_code=404, detail="No resume found. Please upload or paste your resume first.")
    return {"resume": resume, "length": len(resume)}

@api_router.post("/jobs/add")
async def add_job(job: JobLink):
    resume = storage.get_resume()
    if not resume:
        raise HTTPException(status_code=400, detail="Please upload your resume first before adding jobs")
    
    # Create job entry
    job_id = str(uuid.uuid4())
    job_entry = {
        "id": job_id,
        "url": job.url,
        "title": job.title,
        "category": "pending",
        "analysis": "Analyzing...",
        "timestamp": datetime.now(timezone.utc).isoformat()
    }
    storage.add_job(job_entry)
    
    # Analyze in background
    asyncio.create_task(analyze_and_update_job(job_id, resume, job.url, job.title))
    
    return {"message": "Job added successfully. Analysis in progress.", "job_id": job_id}

async def analyze_and_update_job(job_id: str, resume: str, url: str, title: Optional[str]):
    result = await analyze_job_fit(resume, url, title)
    
    # Update job in storage
    for job in storage.jobs:
        if job['id'] == job_id:
            job['category'] = result['category']
            job['analysis'] = result['analysis']
            break

@api_router.get("/jobs", response_model=List[JobResponse])
async def get_all_jobs():
    return storage.get_all_jobs()

@api_router.delete("/jobs/{job_id}")
async def delete_job(job_id: str):
    storage.delete_job(job_id)
    return {"message": "Job deleted successfully"}

@api_router.delete("/jobs")
async def clear_all_jobs():
    storage.clear_all()
    return {"message": "All data cleared successfully"}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)