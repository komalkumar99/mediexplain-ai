import os
import json
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()

# Setup Gemini API key
GEMINI_API_KEY = os.getenv("GOOGLE_API_KEY")
if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)

def summarize_medical_report(extracted_text: str) -> dict:
    """Uses Gemini 1.5 Flash to generate a structured medical report summary and highlight abnormal values."""
    if not GEMINI_API_KEY:
        return {
            "summary": "Google API key is missing. Could not generate summary.",
            "key_findings": [],
            "abnormal_values": [],
            "concerns": [],
            "disclaimer": "This AI-generated report is for informational purposes only and should not replace professional medical advice."
        }
        
    if not extracted_text.strip():
        return {
            "summary": "No extracted text available to summarize.",
            "key_findings": [],
            "abnormal_values": [],
            "concerns": [],
            "disclaimer": "This AI-generated report is for informational purposes only and should not replace professional medical advice."
        }

    # Prompt forcing Gemini to return structured JSON
    prompt = (
        "You are an expert, compassionate AI medical assistant. Your task is to analyze the extracted text "
        "of a medical laboratory or clinical report and summarize it for a non-medical user (patient).\n\n"
        "Please extract and structure the following fields:\n"
        "1. 'summary': A warm, easy-to-understand explanation of what this report is and the overall findings. "
        "Avoid complex jargon and speak directly to a patient.\n"
        "2. 'key_findings': A list of key observations from the report.\n"
        "3. 'abnormal_values': Extract any health metrics that are outside the normal reference ranges. "
        "For each abnormal value, capture:\n"
        "   - 'metric': Name of the test (e.g., Hemoglobin, Glucose, Cholesterol)\n"
        "   - 'value': The value found in the report (e.g., 10.5 g/dL, 180 mg/dL)\n"
        "   - 'normal_range': The normal reference range (e.g., 12.0 - 15.5 g/dL)\n"
        "   - 'status': Either 'low' or 'high'\n"
        "   - 'explanation': A simple 1-sentence explanation of what this means in plain terms.\n"
        "4. 'concerns': A list of potential concerns or things that require doctor attention based on the report.\n"
        "5. 'disclaimer': Explicit safety disclaimer. Always include: 'This AI-generated report is for informational "
        "purposes only and should not replace professional medical advice. Always consult your doctor.'\n\n"
        "Here is the extracted medical report text:\n"
        f"\"\"\"\n{extracted_text}\n\"\"\"\n\n"
        "Respond strictly in valid JSON format matching the schema described."
    )

    try:
        model = genai.GenerativeModel("gemini-3.5-flash")
        response = model.generate_content(
            prompt,
            generation_config={"response_mime_type": "application/json"}
        )
        
        # Parse output as JSON
        summary_data = json.loads(response.text)
        return summary_data
        
    except Exception as e:
        print(f"Error calling Gemini for summarization: {e}")
        # Return fallback structured dict if parsing or API fails
        return {
            "summary": "We encountered an issue generating the summary. However, your report text has been successfully saved, and you can chat with it in the assistant panel.",
            "key_findings": ["Report uploaded successfully."],
            "abnormal_values": [],
            "concerns": ["Unable to automatically parse values. Please ask the AI chat assistant to scan for specific values."],
            "disclaimer": "This AI-generated report is for informational purposes only and should not replace professional medical advice. Always consult your doctor."
        }
