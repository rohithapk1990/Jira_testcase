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
    const genTestCase = document.getElementById('genTestCase');
    const closeTestCase = document.getElementById('closeTestCase');
    const copyPositive = document.getElementById('copyPositive');
    const copyNegative = document.getElementById('copyNegative');
    const dlPosTxt   = document.getElementById('dlPosTxt');
    const dlPosExcel = document.getElementById('dlPosExcel');
    const dlPosPw    = document.getElementById('dlPosPw');
    const dlPosSel   = document.getElementById('dlPosSel');
    const dlNegTxt   = document.getElementById('dlNegTxt');
    const dlNegExcel = document.getElementById('dlNegExcel');
    const dlNegPw    = document.getElementById('dlNegPw');
    const dlNegSel   = document.getElementById('dlNegSel');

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

    // --- Test Case Generator ---
    genTestCase.addEventListener('click', () => {
        if (!currentStoryData) return;
        generateTestCases(currentStoryData);
        switchTab('positive');
        testCaseOverlay.classList.remove('hidden');
    });

    function generateTestCases(data) {
        const fields = data.fields;
        const description = getPlainDescription(fields.description);
        const summary = fields.summary || '';
        const key = data.key || '';

        // ===== POSITIVE TEST CASE =====
        document.getElementById('pos_bugid').innerText = key;
        document.getElementById('pos_summary').innerText = `[Positive] ${summary}`;
        document.getElementById('pos_text').innerText =
            `1. Navigate to the application.\n2. Provide valid inputs for all required fields.\n3. Submit the form / trigger the action.\n\n[Story Description]\n${description || 'No description provided.'}`;
        document.getElementById('pos_expected').innerText =
            `The system should process the valid input successfully and display the expected success response or output.`;
        document.getElementById('pos_actual').innerText =
            `[To be filled after test execution]`;

        // ===== NEGATIVE TEST CASE =====
        document.getElementById('neg_bugid').innerText = key;
        document.getElementById('neg_summary').innerText = `[Negative] ${summary}`;
        document.getElementById('neg_text').innerText =
            `1. Navigate to the application.\n2. Provide invalid, empty, or boundary inputs.\n3. Attempt to submit the form / trigger the action.\n\n[Scenarios to test]\n- Leave required fields empty.\n- Enter special characters / SQL injection inputs.\n- Enter values exceeding max length.\n- Use incorrect format (e.g., invalid email, wrong date).`;
        document.getElementById('neg_expected').innerText =
            `The system should display appropriate validation errors, reject the input, and NOT process the invalid request.`;
        document.getElementById('neg_actual').innerText =
            `[To be filled after test execution]`;
    }

    // --- Copy functions ---
    function copyTCToClipboard(prefix, btnEl) {
        const fields = ['Bug ID', 'Summary', 'Steps / Text', 'Expected Result', 'Actual Result'];
        const ids = [`${prefix}_bugid`, `${prefix}_summary`, `${prefix}_text`, `${prefix}_expected`, `${prefix}_actual`];
        let text = '';
        fields.forEach((f, i) => {
            text += `${f}:\n${document.getElementById(ids[i]).innerText}\n\n`;
        });
        navigator.clipboard.writeText(text).then(() => {
            const orig = btnEl.innerText;
            btnEl.innerText = '✅ Copied!';
            setTimeout(() => { btnEl.innerText = orig; }, 2000);
        });
    }

    copyPositive.addEventListener('click', () => copyTCToClipboard('pos', copyPositive));
    copyNegative.addEventListener('click', () => copyTCToClipboard('neg', copyNegative));

    // --- Get field values from DOM ---
    function getTCFields(prefix) {
        return {
            bugId:    document.getElementById(`${prefix}_bugid`).innerText.trim(),
            summary:  document.getElementById(`${prefix}_summary`).innerText.trim(),
            text:     document.getElementById(`${prefix}_text`).innerText.trim(),
            expected: document.getElementById(`${prefix}_expected`).innerText.trim(),
            actual:   document.getElementById(`${prefix}_actual`).innerText.trim(),
        };
    }

    // --- Server-side download ---
    async function serverDownload(prefix, tcType, fileFormat) {
        const f = getTCFields(prefix);
        const payload = {
            tc_type:   tcType,
            bug_id:    f.bugId,
            summary:   f.summary,
            text:      f.text,
            expected:  f.expected,
            actual:    f.actual,
            file_format: fileFormat
        };

        try {
            const response = await fetch('/download-testcase', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const err = await response.json();
                alert(`Download failed: ${err.detail || 'Unknown error'}`);
                return;
            }

            // Get filename from Content-Disposition header
            const disposition = response.headers.get('Content-Disposition') || '';
            const match = disposition.match(/filename="?([^"]+)"?/);
            const filename = match ? match[1] : `testcase_${tcType.toLowerCase()}.${fileFormat}`;

            const blob = await response.blob();
            const url  = URL.createObjectURL(blob);
            const a    = document.createElement('a');
            a.href     = url;
            a.download = filename;
            a.style.display = 'none';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (err) {
            alert(`Download error: ${err.message}`);
        }
    }

    dlPosTxt.addEventListener('click', () => serverDownload('pos', 'POSITIVE', 'txt'));
    dlPosExcel.addEventListener('click', () => serverDownload('pos', 'POSITIVE', 'excel'));
    dlNegTxt.addEventListener('click', () => serverDownload('neg', 'NEGATIVE', 'txt'));
    dlNegExcel.addEventListener('click', () => serverDownload('neg', 'NEGATIVE', 'excel'));

    // --- Automation Download Logic ---
    async function downloadAutomationScript(prefix, tcType, scriptType) {
        const f = getTCFields(prefix);
        const payload = {
            script_type: scriptType,
            tc_type: tcType,
            bug_id: f.bugId,
            summary: f.summary,
            text: f.text,
            expected: f.expected
        };

        try {
            const response = await fetch('/download-automation', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const err = await response.json();
                alert(`Script Generation failed: ${err.detail || 'Unknown error'}`);
                return;
            }

            const disposition = response.headers.get('Content-Disposition') || '';
            const match = disposition.match(/filename="?([^"]+)"?/);
            const filename = match ? match[1] : `testcase_${scriptType}.py`;

            const blob = await response.blob();
            const url  = URL.createObjectURL(blob);
            const a    = document.createElement('a');
            a.href     = url;
            a.download = filename;
            a.style.display = 'none';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch(err) {
            alert(`Download error: ${err.message}`);
        }
    }

    dlPosPw.addEventListener('click', () => downloadAutomationScript('pos', 'POSITIVE', 'playwright'));
    dlPosSel.addEventListener('click', () => downloadAutomationScript('pos', 'POSITIVE', 'selenium'));
    dlNegPw.addEventListener('click', () => downloadAutomationScript('neg', 'NEGATIVE', 'playwright'));
    dlNegSel.addEventListener('click', () => downloadAutomationScript('neg', 'NEGATIVE', 'selenium'));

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
});
