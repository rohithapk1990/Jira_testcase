from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import requests
from requests.auth import HTTPBasicAuth
from typing import Optional
import uvicorn
import csv
import io
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment

app = FastAPI(title="Jira Story Fetcher API")

class JiraFetchRequest(BaseModel):
    project_url: str
    email: str
    api_key: str
    story_id: str
    username: Optional[str] = None

class TestCaseDownloadRequest(BaseModel):
    tc_type: str        # "POSITIVE" or "NEGATIVE"
    bug_id: str
    summary: str
    text: str
    expected: str
    actual: str
    file_format: str    # "csv" or "txt"

class OpenRouterTestGenRequest(BaseModel):
    summary: str
    description: str
    api_key: str
    story_id: str

@app.post("/fetch-story")
async def fetch_story(data: JiraFetchRequest):
    """
    Proxies a request to the Jira REST API to fetch a specific story.
    Bypasses CORS and handles Basic Auth.
    """
    # Clean up project URL
    base_url = data.project_url.rstrip("/")
    if not (base_url.startswith("http://") or base_url.startswith("https://")):
        base_url = f"https://{base_url}"
    
    # Atlassian REST API v3 endpoint for single issue
    api_endpoint = f"{base_url}/rest/api/3/issue/{data.story_id}"
    
    try:
        auth_user = data.email if data.email else data.username
        
        if not auth_user:
            raise HTTPException(status_code=400, detail="Either Email or Username is required.")

        auth = HTTPBasicAuth(auth_user, data.api_key)
        
        response = requests.get(api_endpoint, auth=auth, timeout=10)
        
        if response.status_code == 200:
            return response.json()
        elif response.status_code == 401:
            raise HTTPException(status_code=401, detail="Authentication failed. Please verify your Email/Username and API Key.")
        elif response.status_code == 404:
            raise HTTPException(status_code=404, detail=f"Issue/Story '{data.story_id}' not found in project.")
        elif response.status_code == 403:
            raise HTTPException(status_code=403, detail="Forbidden: You do not have permission to view this issue.")
        else:
            try:
                error_data = response.json()
                error_msgs = error_data.get("errorMessages", [f"HTTP {response.status_code}"])
                detail = ". ".join(error_msgs)
            except:
                detail = f"Jira API Error: HTTP {response.status_code}"
            raise HTTPException(status_code=response.status_code, detail=detail)
            
    except requests.exceptions.Timeout:
        raise HTTPException(status_code=504, detail="The request to Jira timed out.")
    except requests.exceptions.RequestException as e:
        raise HTTPException(status_code=500, detail=f"Failed to connect to Jira: {str(e)}")


@app.post("/download-testcase")
async def download_testcase(data: TestCaseDownloadRequest):
    """
    Generates a downloadable test case file.
    Supports: 'excel' (.xlsx), 'csv' (.csv), 'txt' (.txt)
    """
    slug = (data.bug_id.replace(" ", "_") or "testcase")
    label = data.tc_type.upper()

    # ── EXCEL (.xlsx) ──────────────────────────────────────────
    if data.file_format == "excel":
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = f"{label} Test Case"

        headers = ["Type", "Bug ID", "Summary", "Steps / Text", "Expected Result", "Actual Result"]
        values  = [label, data.bug_id, data.summary, data.text, data.expected, data.actual]

        # Header row style
        is_positive = label == "POSITIVE"
        header_fill_color = "1A7A4A" if is_positive else "A93226"  # green / red
        header_font_color = "FFFFFF"

        for col_idx, header in enumerate(headers, start=1):
            cell = ws.cell(row=1, column=col_idx, value=header)
            cell.font      = Font(bold=True, color=header_font_color, size=11)
            cell.fill      = PatternFill("solid", fgColor=header_fill_color)
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

        # Data row
        row_fill = "E9F7EF" if is_positive else "FDEDEC"  # light green / light red
        for col_idx, value in enumerate(values, start=1):
            cell = ws.cell(row=2, column=col_idx, value=value)
            cell.fill      = PatternFill("solid", fgColor=row_fill)
            cell.alignment = Alignment(vertical="top", wrap_text=True)
            cell.font      = Font(size=11)

        # Auto column widths (capped at 60)
        col_widths = [12, 12, 40, 60, 50, 50]
        for i, width in enumerate(col_widths, start=1):
            ws.column_dimensions[openpyxl.utils.get_column_letter(i)].width = width

        ws.row_dimensions[1].height = 22
        ws.row_dimensions[2].height = 120

        # Save to buffer
        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)

        filename = f"{slug}_{label.lower()}.xlsx"
        return StreamingResponse(
            buf,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'}
        )

    # ── CSV (.csv) ─────────────────────────────────────────────
    elif data.file_format == "csv":
        output = io.StringIO()
        writer = csv.writer(output, quoting=csv.QUOTE_ALL, lineterminator="\r\n")
        writer.writerow(["Type", "Bug ID", "Summary", "Steps / Text", "Expected Result", "Actual Result"])
        writer.writerow([label, data.bug_id, data.summary, data.text, data.expected, data.actual])
        csv_bytes = ("\ufeff" + output.getvalue()).encode("utf-8-sig")
        filename = f"{slug}_{label.lower()}.csv"
        return StreamingResponse(
            io.BytesIO(csv_bytes),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'}
        )

    # ── TXT (.txt) ─────────────────────────────────────────────
    elif data.file_format == "txt":
        sep = "=" * 50
        txt = (
            f"MANUAL TEST CASE - {label}\n{sep}\n\n"
            f"Bug ID         : {data.bug_id}\n"
            f"Summary        : {data.summary}\n\n"
            f"Steps / Text   :\n{data.text}\n\n"
            f"Expected Result:\n{data.expected}\n\n"
            f"Actual Result  :\n{data.actual}\n"
        )
        filename = f"{slug}_{label.lower()}.txt"
        return StreamingResponse(
            io.BytesIO(txt.encode("utf-8")),
            media_type="text/plain; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'}
        )

    raise HTTPException(status_code=400, detail="Invalid file_format. Use 'excel', 'csv', or 'txt'.")

class AutomationDownloadRequest(BaseModel):
    script_type: str    # "playwright" or "selenium"
    tc_type: str        # "POSITIVE" or "NEGATIVE"
    bug_id: str
    summary: str
    text: str
    expected: str

@app.post("/generate-ai-testcases")
async def generate_ai_testcases(data: OpenRouterTestGenRequest):
    """
    Uses OpenRouter API to generate structured test cases based on Jira story details.
    """
    if not data.api_key:
        raise HTTPException(status_code=400, detail="OpenRouter API Key is required for AI generation.")

    url = "https://openrouter.ai/api/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {data.api_key}",
        "Content-Type": "application/json",
        "HTTP-Referer": "http://127.0.0.1:8001",
        "X-Title": "Jira Story Fetcher"
    }
    
    prompt = f"""
    You are a Senior QA Automation Engineer. Generate a comprehensive set of structured manual test cases (covering both POSITIVE and NEGATIVE scenarios) for the following Jira Story.
    
    STORY ID: {data.story_id}
    SUMMARY: {data.summary}
    DESCRIPTION: {data.description}
    
    Return the response in EXACTLY the following JSON format:
    {{
      "test_cases": [
        {{
          "type": "POSITIVE",
          "summary": "...",
          "steps": "...",
          "expected": "..."
        }},
        {{
          "type": "NEGATIVE",
          "summary": "...",
          "steps": "...",
          "expected": "..."
        }},
        ...
      ]
    }}
    
    Ensure you cover functional requirements, edge cases, and validation logic.
    Keep the steps clear and numbered.
    """

    payload = {
        "model": "meta-llama/llama-3.1-70b-instruct",
        "messages": [
            {"role": "system", "content": "You are a helpful assistant that generates structured QA test cases in JSON format."},
            {"role": "user", "content": prompt}
        ],
        "response_format": {"type": "json_object"},
        "temperature": 0.5
    }

    try:
        response = requests.post(url, headers=headers, json=payload, timeout=30)
        if response.status_code == 200:
            return response.json()
        else:
            print(f"OpenRouter Error Status: {response.status_code}")
            print(f"OpenRouter Error Body: {response.text}")
            try:
                err_info = response.json()
                msg = err_info.get("error", {}).get("message", f"OpenRouter Error: {response.status_code}")
            except:
                msg = f"OpenRouter API Error: {response.status_code}"
            raise HTTPException(status_code=response.status_code, detail=msg)
    except requests.exceptions.RequestException as e:
        print(f"Connection error to OpenRouter: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to connect to OpenRouter: {str(e)}")


@app.post("/generate-ai-python")
async def generate_ai_python(data: OpenRouterTestGenRequest):
    """
    Uses OpenRouter API to generate a full Playwright Python script based on Jira story details.
    """
    if not data.api_key:
        raise HTTPException(status_code=400, detail="OpenRouter API Key is required for script generation.")

    url = "https://openrouter.ai/api/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {data.api_key}",
        "Content-Type": "application/json",
        "HTTP-Referer": "http://127.0.0.1:8001",
        "X-Title": "Jira Story Fetcher"
    }
    
    prompt = f"""
    You are a Senior Automation Engineer. Write a complete, production-ready Playwright Python script using pytest for the following Jira Story.
    
    STORY ID: {data.story_id}
    SUMMARY: {data.summary}
    DESCRIPTION: {data.description}
    
    REQUIREMENTS:
    1. Use pytest and playwright sync_api.
    2. Include Allure steps for each action.
    3. The script MUST include a fixture to run in HEADED mode (headless=False).
    4. Implement meaningful assertions based on the story description.
    5. Include comments explaining the steps.
    6. Return ONLY the Python code, no markdown formatting or extra text.
    """

    payload = {
        "model": "meta-llama/llama-3.1-70b-instruct",
        "messages": [
            {"role": "system", "content": "You are a specialized Python developer who only returns raw source code without markdown blocks or explanations."},
            {"role": "user", "content": prompt}
        ],
        "temperature": 0.3
    }

    try:
        response = requests.post(url, headers=headers, json=payload, timeout=40)
        if response.status_code == 200:
            res_json = response.json()
            code = res_json["choices"][0]["message"]["content"]
            # Remove markdown code blocks if AI included them despite instructions
            code = code.replace("```python", "").replace("```", "").strip()
            
            filename = f"test_{data.story_id.lower().replace('-', '_')}_ai_pw.py"
            return StreamingResponse(
                io.BytesIO(code.encode("utf-8")),
                media_type="text/x-python; charset=utf-8",
                headers={"Content-Disposition": f'attachment; filename="{filename}"'}
            )
        else:
            print(f"OpenRouter Script Gen Error Status: {response.status_code}")
            print(f"OpenRouter Script Gen Error Body: {response.text}")
            raise HTTPException(status_code=response.status_code, detail=f"OpenRouter API Error: {response.status_code}")
    except Exception as e:
        print(f"Exception during AI script generation: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/download-automation")
async def download_automation(data: AutomationDownloadRequest):
    """
    Generates a starter Playwright or Selenium test script based on the manual test case.
    """
    slug = (data.bug_id.replace(" ", "_") or "testcase")
    label = data.tc_type.upper()
    
    # Clean up steps for comment block
    steps_comment = "\n    # ".join(data.text.split("\n"))
    
    if data.script_type == "playwright":
        template = f'''"""
Playwright Test Script
Generated from Jira Story: {data.bug_id}
Type: {label}
Summary: {data.summary}
"""
import pytest
import allure
from playwright.sync_api import Page, expect

# Forces Pytest to run this script in a visible browser (headed mode)
@pytest.fixture(scope="session")
def browser_type_launch_args(browser_type_launch_args):
    return {{
        **browser_type_launch_args,
        "headless": False,
        "slow_mo": 500  # slows down clicks so you can watch what happens
    }}

def test_{slug.lower().replace("-", "_")}_{label.lower()}(page: Page):
    """
    Test Steps:
    # {steps_comment}
    
    Expected Result:
    # {data.expected}
    """
    with allure.step("Navigate to application"):
        # TODO: Implement navigation
        # page.goto("https://your-application-url.com")
        pass
    
    with allure.step("Test Actions"):
        # TODO: Implement test steps here
        pass

    with allure.step("Verify Expected Result"):
        # TODO: Implement assertions
        # expect(page.locator(".success-message")).to_be_visible()
        pass

if __name__ == "__main__":
    pytest.main(["-v", __file__])
'''
        filename = f"test_{slug.lower()}_{label.lower()}_pw.py"
        
    elif data.script_type == "selenium":
        template = f'''"""
Selenium Test Script
Generated from Jira Story: {data.bug_id}
Type: {label}
Summary: {data.summary}
"""
import pytest
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC

@pytest.fixture
def driver():
    # Setup WebDriver (e.g., Chrome)
    driver = webdriver.Chrome()
    driver.implicitly_wait(10)
    yield driver
    driver.quit()

def test_{slug.lower().replace("-", "_")}_{label.lower()}(driver):
    """
    Test Steps:
    # {steps_comment}
    
    Expected Result:
    # {data.expected}
    """
    # TODO: Implement navigation
    # driver.get("https://your-application-url.com")
    
    # TODO: Implement test steps here
    pass
    
    # TODO: Implement assertions
    # WebDriverWait(driver, 10).until(EC.presence_of_element_located((By.CLASS_NAME, 'success-message')))
'''
        filename = f"test_{slug.lower()}_{label.lower()}_sel.py"
        
    else:
        raise HTTPException(status_code=400, detail="Invalid script_type. Use 'playwright' or 'selenium'.")

    return StreamingResponse(
        io.BytesIO(template.encode("utf-8")),
        media_type="text/x-python; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )


# Mount static files to serve the frontend
# Note: Ensure the 'static' directory exists before running
app.mount("/", StaticFiles(directory="static", html=True), name="static")


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8001)
