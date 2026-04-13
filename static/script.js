document.addEventListener('DOMContentLoaded', () => {
    const fetchForm = document.getElementById('fetchForm');
    const fetchBtn = document.getElementById('fetchBtn');
    const loader = document.getElementById('loader');
    const btnText = document.querySelector('.btn-text');

    const resultCard = document.getElementById('resultCard');
    const emptyState = document.getElementById('emptyState');
    const storyContent = document.getElementById('storyContent');
    const errorContainer = document.getElementById('errorContainer');

    const uiElements = {
        key: document.getElementById('res_key'),
        summary: document.getElementById('res_summary'),
        status: document.getElementById('res_status'),
        priority: document.getElementById('res_priority'),
        assignee: document.getElementById('res_assignee'),
        description: document.getElementById('res_description'),
        raw_json: document.getElementById('raw_json')
    };

    const rawOverlay = document.getElementById('rawOverlay');
    const toggleRaw = document.getElementById('toggleRaw');
    const closeRaw = document.getElementById('closeRaw');

    const testCaseOverlay = document.getElementById('testCaseOverlay');
    const genManualTC = document.getElementById('genManualTC');
    const genPlaywrightScript = document.getElementById('genPlaywrightScript');
    const closeTestCase = document.getElementById('closeTestCase');

    // Tabs
    const tabPositive = document.getElementById('tabPositive');
    const tabNegative = document.getElementById('tabNegative');
    const panelPositive = document.getElementById('panelPositive');
    const panelNegative = document.getElementById('panelNegative');

    let currentStoryData = null;

    // --- Tab switching ---
    tabPositive.addEventListener('click', () => switchTab('positive'));
    tabNegative.addEventListener('click', () => switchTab('negative'));

    function switchTab(tab) {
        if (tab === 'positive') {
            tabPositive.classList.add('active');
            tabNegative.classList.remove('active');
            panelPositive.classList.remove('hidden');
            panelNegative.classList.add('hidden');
        } else {
            tabNegative.classList.add('active');
            tabPositive.classList.remove('active');
            panelNegative.classList.remove('hidden');
            panelPositive.classList.add('hidden');
        }
    }

    // --- Fetch Story ---
    fetchForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        setLoading(true);
        hideAll();

        const payload = {
            project_url: document.getElementById('project_url').value,
            email: document.getElementById('email').value,
            story_id: document.getElementById('story_id').value,
            api_key: document.getElementById('api_key').value
        };

        try {
            const response = await fetch('/fetch-story', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const data = await response.json();

            if (response.ok) {
                currentStoryData = data;
                renderStory(data);
            } else {
                showError(data.detail || 'An unexpected error occurred.');
            }
        } catch (err) {
            showError('Failed to connect to the backend server.');
        } finally {
            setLoading(false);
        }
    });

    // --- Render story ---
    function renderStory(data) {
        const fields = data.fields;

        uiElements.key.textContent = data.key;
        uiElements.summary.textContent = fields.summary;
        uiElements.status.textContent = fields.status?.name || 'Unknown';
        uiElements.priority.textContent = fields.priority?.name || 'None';
        uiElements.assignee.textContent = fields.assignee?.displayName || 'Unassigned';
        uiElements.description.innerHTML = formatADF(fields.description);
        uiElements.raw_json.textContent = JSON.stringify(data, null, 2);

        storyContent.classList.remove('hidden');
    }

    // --- ADF parser ---
    function formatADF(adf) {
        if (!adf) return 'No description provided.';
        let text = '';
        function extractText(node) {
            if (node.text) text += node.text;
            if (node.content) node.content.forEach(extractText);
            if (node.type === 'paragraph') text += '\n\n';
        }
        try {
            extractText(adf);
            return text.trim().replace(/\n/g, '<br>') || 'No description provided.';
        } catch (e) {
            return 'Error parsing description.';
        }
    }

    function getPlainDescription(adf) {
        if (!adf) return '';
        let text = '';
        function extractText(node) {
            if (node.text) text += node.text;
            if (node.content) node.content.forEach(extractText);
            if (node.type === 'paragraph') text += '\n';
        }
        try { extractText(adf); } catch (e) {}
        return text.trim();
    }

    // --- Generate Manual Testcases ---
    genManualTC.addEventListener('click', async () => {
        if (!currentStoryData) return;
        
                const openrouterKey = document.getElementById('openrouter_api_key').value.trim();
                
                if (openrouterKey) {
                    const originalText = genManualTC.innerText;
                    genManualTC.innerText = '🤖 Generating Manual TCs...';
                    genManualTC.disabled = true;
                    
                    try {
                        const fields = currentStoryData.fields;
                        const description = getPlainDescription(fields.description);
                        const summary = fields.summary || '';
                        const storyId = currentStoryData.key || '';

                        const response = await fetch('/generate-ai-testcases', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                summary: summary,
                                description: description,
                                api_key: openrouterKey,
                                story_id: storyId
                            })
                        });

                if (response.ok) {
                    const aiData = await response.json();
                    
                    if (aiData.choices && aiData.choices[0]) {
                        const content = JSON.parse(aiData.choices[0].message.content);
                        renderAITestCases(storyId, content);
                        switchTab('positive');
                        testCaseOverlay.classList.remove('hidden');
                    } else {
                        alert('Invalid response format from OpenRouter.');
                    }
                } else {
                    const err = await response.json();
                    alert(`AI Error: ${err.detail || 'Unknown error'}`);
                }
            } catch (err) {
                alert('Failed to generate AI test cases.');
            } finally {
                genManualTC.innerText = originalText;
                genManualTC.disabled = false;
            }
        } else {
            generateTestCases(currentStoryData);
            switchTab('positive');
            testCaseOverlay.classList.remove('hidden');
        }
    });

    // --- Generate Playwright Scripts ---
    genPlaywrightScript.addEventListener('click', async () => {
        if (!currentStoryData) return;

        const openrouterKey = document.getElementById('openrouter_api_key').value.trim();
        const storyId = currentStoryData.key || 'TASK-1';
        const fields = currentStoryData.fields;
        const description = getPlainDescription(fields.description);
        const summary = fields.summary || '';
        
        if (openrouterKey) {
            const originalText = genPlaywrightScript.innerText;
            genPlaywrightScript.innerText = '🤖 Coding Playwright...';
            genPlaywrightScript.disabled = true;

            try {
                const response = await fetch('/generate-ai-python', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        summary: summary,
                        description: description,
                        api_key: openrouterKey,
                        story_id: storyId
                    })
                });

                if (response.ok) {
                    const code = await response.text();
                    document.getElementById('scriptCode').textContent = code;
                    document.getElementById('scriptOverlay').classList.remove('hidden');
                } else {
                    const err = await response.json();
                    alert(`AI Error: ${err.detail || 'Unknown error'}`);
                }
            } catch (err) {
                alert('Failed to connect to AI server.');
            } finally {
                genPlaywrightScript.innerText = originalText;
                genPlaywrightScript.disabled = false;
            }
        } else {
            alert('Please provide an OpenRouter API Key to generate AI Playwright scripts.');
        }
    });

    function renderAITestCases(key, content) {
        const posList = document.getElementById('positiveList');
        const negList = document.getElementById('negativeList');
        posList.innerHTML = '';
        negList.innerHTML = '';

        if (content.test_cases && Array.isArray(content.test_cases)) {
            content.test_cases.forEach((tc, index) => {
                const tcEl = createTCElement(key, tc, index);
                if (tc.type.toUpperCase() === 'POSITIVE') {
                    posList.appendChild(tcEl);
                } else {
                    negList.appendChild(tcEl);
                }
            });
        }
    }

    function createTCElement(key, tc, index) {
        const div = document.createElement('div');
        div.className = 'tc-display dynamic-tc';
        div.innerHTML = `
            <div class="tc-panel-header-mini">
                <span class="tc-badge-mini ${tc.type.toLowerCase()}">${tc.type}</span>
                <div class="tc-actions">
                    <button class="btn-copy-mini">Copy</button>
                    <button class="btn-download-mini txt">TXT</button>
                    <button class="btn-download-mini excel">XLSX</button>
                    <button class="btn-script-mini pw">PW</button>
                </div>
            </div>
            <div class="tc-item">
                <label>Summary</label>
                <div class="tc-value tc-summary" contenteditable="true">${tc.summary}</div>
            </div>
            <div class="tc-item">
                <label>Steps / Text</label>
                <div class="tc-value tc-steps" contenteditable="true">${tc.steps}</div>
            </div>
            <div class="tc-row">
                <div class="tc-item">
                    <label>Expected Result</label>
                    <div class="tc-value tc-expected" contenteditable="true">${tc.expected}</div>
                </div>
                <div class="tc-item">
                    <label>Actual Result</label>
                    <div class="tc-value tc-actual" contenteditable="true">[Pending]</div>
                </div>
            </div>
        `;

        // Event Listeners
        div.querySelector('.btn-copy-mini').addEventListener('click', (e) => {
            const btn = e.target;
            const summary = div.querySelector('.tc-summary').innerText;
            const steps = div.querySelector('.tc-steps').innerText;
            const expected = div.querySelector('.tc-expected').innerText;
            const actual = div.querySelector('.tc-actual').innerText;
            const text = `Type: ${tc.type}\nSummary: ${summary}\nSteps:\n${steps}\nExpected: ${expected}\nActual: ${actual}`;
            navigator.clipboard.writeText(text).then(() => {
                btn.innerText = '✅';
                setTimeout(() => btn.innerText = 'Copy', 2000);
            });
        });

        div.querySelector('.btn-download-mini.txt').addEventListener('click', () => {
            const summary = div.querySelector('.tc-summary').innerText;
            const steps = div.querySelector('.tc-steps').innerText;
            const expected = div.querySelector('.tc-expected').innerText;
            const actual = div.querySelector('.tc-actual').innerText;
            serverDownloadCustom(tc.type, key, summary, steps, expected, actual, 'txt');
        });

        div.querySelector('.btn-download-mini.excel').addEventListener('click', () => {
            const summary = div.querySelector('.tc-summary').innerText;
            const steps = div.querySelector('.tc-steps').innerText;
            const expected = div.querySelector('.tc-expected').innerText;
            const actual = div.querySelector('.tc-actual').innerText;
            serverDownloadCustom(tc.type, key, summary, steps, expected, actual, 'excel');
        });

        div.querySelector('.btn-script-mini.pw').addEventListener('click', () => {
            const summary = div.querySelector('.tc-summary').innerText;
            const steps = div.querySelector('.tc-steps').innerText;
            const expected = div.querySelector('.tc-expected').innerText;
            downloadAutomationScriptCustom(tc.type, key, summary, steps, expected, 'playwright');
        });

        return div;
    }

    async function serverDownloadCustom(tcType, bugId, summary, text, expected, actual, format) {
        const payload = { tc_type: tcType, bug_id: bugId, summary, text, expected, actual, file_format: format };
        const response = await fetch('/download-testcase', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (response.ok) {
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            const ext = format === 'excel' ? 'xlsx' : format;
            a.download = `${bugId}_${tcType.toLowerCase()}.${ext}`;
            a.click();
        }
    }

    async function downloadAutomationScriptCustom(tcType, bugId, summary, text, expected, scriptType) {
        const payload = { script_type: scriptType, tc_type: tcType, bug_id: bugId, summary, text, expected };
        const response = await fetch('/download-automation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (response.ok) {
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `test_${bugId.toLowerCase()}_${tcType.toLowerCase()}_pw.py`;
            a.click();
        }
    }

    function generateTestCases(data) {
        const fields = data.fields;
        const description = getPlainDescription(fields.description);
        const summary = fields.summary || '';
        const key = data.key || '';

        const content = {
            test_cases: [
                {
                    type: 'POSITIVE',
                    summary: `Verify successful login/action for ${summary}`,
                    steps: `1. Navigate to the application.\n2. Provide valid inputs.\n3. Verify success.\n\nContext:\n${description}`,
                    expected: `Application should behave as expected according to description.`
                },
                {
                    type: 'NEGATIVE',
                    summary: `Verify error handling for ${summary}`,
                    steps: `1. Navigate to the application.\n2. Provide invalid/empty inputs.\n3. Verify error messages.`,
                    expected: `Application should display validation errors.`
                }
            ]
        };
        renderAITestCases(key, content);
    }

    // --- Copy functions ---
    // Dynamic test cases handle their own copying and downloading.

    // --- Get field values from DOM ---
    // Removed legacy UI handlers.

    // --- Overlay logic ---
    closeTestCase.addEventListener('click', () => testCaseOverlay.classList.add('hidden'));
    testCaseOverlay.addEventListener('click', (e) => {
        if (e.target === testCaseOverlay) testCaseOverlay.classList.add('hidden');
    });

    toggleRaw.addEventListener('click', () => rawOverlay.classList.remove('hidden'));
    closeRaw.addEventListener('click', () => rawOverlay.classList.add('hidden'));
    rawOverlay.addEventListener('click', (e) => {
        if (e.target === rawOverlay) rawOverlay.classList.add('hidden');
    });

    // --- Password Visibility Toggle ---
    document.querySelectorAll('.toggle-pwd').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-target');
            const input = document.getElementById(targetId);
            if (input.type === 'password') {
                input.type = 'text';
                btn.innerText = '👓';
            } else {
                input.type = 'password';
                btn.innerText = '👁️';
            }
        });
    });

    // --- Local Storage Management ---
    const storageKeys = ['project_url', 'email', 'api_key', 'openrouter_api_key'];
    
    // Load stored values
    storageKeys.forEach(key => {
        const storedValue = localStorage.getItem(`jira_fetcher_${key}`);
        if (storedValue) {
            const el = document.getElementById(key);
            if (el) el.value = storedValue;
        }
    });

    // Save on change
    storageKeys.forEach(key => {
        const el = document.getElementById(key);
        if (el) {
            el.addEventListener('input', () => {
                localStorage.setItem(`jira_fetcher_${key}`, el.value);
            });
        }
    });

    // --- Sync OpenRouter Keys ---
    const mainOpenRouterInput = document.getElementById('openrouter_api_key');
    const overlayOpenRouterInput = document.getElementById('overlay_openrouter_key');

    // Initial sync
    overlayOpenRouterInput.value = mainOpenRouterInput.value;

    mainOpenRouterInput.addEventListener('input', () => {
        overlayOpenRouterInput.value = mainOpenRouterInput.value;
    });
    overlayOpenRouterInput.addEventListener('input', () => {
        mainOpenRouterInput.value = overlayOpenRouterInput.value;
        localStorage.setItem('jira_fetcher_openrouter_api_key', overlayOpenRouterInput.value);
    });

    // --- Helpers ---
    function setLoading(isLoading) {
        fetchBtn.disabled = isLoading;
        loader.style.display = isLoading ? 'block' : 'none';
        btnText.style.opacity = isLoading ? '0.3' : '1';
    }

    function showError(msg) {
        errorContainer.querySelector('.error-msg').textContent = msg;
        errorContainer.classList.remove('hidden');
    }

    function hideAll() {
        emptyState.classList.add('hidden');
        storyContent.classList.add('hidden');
        errorContainer.classList.add('hidden');
    }
    // --- Script Overlay Logic ---
    const scriptOverlay = document.getElementById('scriptOverlay');
    const closeScript = document.getElementById('closeScript');
    const copyScript = document.getElementById('copyScript');
    const dlScriptFile = document.getElementById('dlScriptFile');

    if (closeScript) {
        closeScript.addEventListener('click', () => scriptOverlay.classList.add('hidden'));
    }
    if (scriptOverlay) {
        scriptOverlay.addEventListener('click', (e) => {
            if (e.target === scriptOverlay) scriptOverlay.classList.add('hidden');
        });
    }

    if (copyScript) {
        copyScript.addEventListener('click', () => {
            const code = document.getElementById('scriptCode').textContent;
            navigator.clipboard.writeText(code).then(() => {
                const orig = copyScript.innerText;
                copyScript.innerText = '✅ Copied!';
                setTimeout(() => copyScript.innerText = orig, 2000);
            });
        });
    }

    if (dlScriptFile) {
        dlScriptFile.addEventListener('click', () => {
            const code = document.getElementById('scriptCode').textContent;
            const storyId = document.getElementById('res_key').textContent || 'TASK';
            const blob = new Blob([code], { type: 'text/x-python' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `test_${storyId.toLowerCase().replace('-', '_')}_pw.py`;
            a.click();
            URL.revokeObjectURL(url);
        });
    }
});
