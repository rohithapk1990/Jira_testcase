import os
import subprocess
import time
import webbrowser
import sys

def run_edge():
    # Start the FastAPI server if it's not already running
    # Note: We assume the user wants a clean start or is running this script to launch everything.
    # However, since we already have a running server from the previous turns, 
    # we'll just try to open the browser. 
    # If we wanted to ensure the server is up, we'd check if port 8001 is active.
    
    url = "http://127.0.0.1:8001"
    
    print(f"Opening {url} in Edge specifically...")
    
    # Common paths for Edge on Windows
    edge_paths = [
        os.path.expandvars(r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"),
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"
    ]
    
    launched = False
    for path in edge_paths:
        if os.path.exists(path):
            try:
                subprocess.Popen([path, url])
                launched = True
                print(f"Launched Edge from: {path}")
                break
            except Exception as e:
                print(f"Failed to launch Edge from {path}: {e}")

    if not launched:
        print("Edge not found in common locations. Falling back to default browser...")
        webbrowser.open(url)

if __name__ == "__main__":
    run_edge()
