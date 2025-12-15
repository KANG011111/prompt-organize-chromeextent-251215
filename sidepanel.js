document.addEventListener('DOMContentLoaded', () => {
    const fileUpload = document.getElementById('file-upload');
    const searchInput = document.getElementById('search-input');
    const promptsList = document.getElementById('prompts-list');

    let allData = null; // Store the full parsed JSON

    // Load persisted data if any
    chrome.storage.local.get(['promptsData'], (result) => {
        if (result.promptsData) {
            allData = result.promptsData;
            renderPrompts(allData);
        }
    });

    // Handle File Upload
    fileUpload.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const json = JSON.parse(event.target.result);
                // Basic validation could go here
                if (json.categories && Array.isArray(json.categories)) {
                    allData = json;
                    // Save to storage
                    chrome.storage.local.set({ promptsData: json });
                    renderPrompts(allData);
                    showToast('Import Successful');
                } else {
                    alert('Invalid JSON format: missing "categories" array.');
                }
            } catch (err) {
                alert('Error parsing JSON: ' + err.message);
            }
        };
        reader.readAsText(file);
    });

    // Handle Search
    searchInput.addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase();
        if (!allData) return;
        renderPrompts(allData, query);
    });

    function renderPrompts(data, filter = '') {
        promptsList.innerHTML = '';

        if (!data || !data.categories) {
            promptsList.innerHTML = '<div class="empty-state"><p>No data loaded.</p></div>';
            return;
        }

        let hasResults = false;

        data.categories.forEach(category => {
            // Filter items in this category
            const filteredItems = category.items.filter(item => {
                if (!filter) return true;
                const matchTitle = item.title.toLowerCase().includes(filter);
                const matchContent = item.content.toLowerCase().includes(filter);
                const matchTags = item.tags ? item.tags.some(t => t.toLowerCase().includes(filter)) : false;
                return matchTitle || matchContent || matchTags;
            });

            if (filteredItems.length > 0) {
                hasResults = true;
                const group = document.createElement('div');
                group.className = 'category-group';

                const title = document.createElement('div');
                title.className = 'category-title';
                title.textContent = category.name;
                group.appendChild(title);

                filteredItems.forEach(item => {
                    const promptEl = document.createElement('div');
                    promptEl.className = 'prompt-item';
                    promptEl.dataset.content = item.content;

                    const pTitle = document.createElement('div');
                    pTitle.className = 'prompt-title';
                    pTitle.textContent = item.title;

                    const pPreview = document.createElement('div');
                    pPreview.className = 'prompt-preview';
                    pPreview.textContent = item.content;

                    promptEl.appendChild(pTitle);
                    promptEl.appendChild(pPreview);

                    if (item.tags && item.tags.length) {
                        const tagsDiv = document.createElement('div');
                        tagsDiv.className = 'prompt-tags';
                        item.tags.forEach(tag => {
                            const t = document.createElement('span');
                            t.className = 'tag';
                            t.textContent = tag;
                            tagsDiv.appendChild(t);
                        });
                        promptEl.appendChild(tagsDiv);
                    }

                    // Click Handler
                    promptEl.addEventListener('click', () => {
                        insertPrompt(item.content);
                    });

                    group.appendChild(promptEl);
                });

                promptsList.appendChild(group);
            }
        });

        if (!hasResults) {
            promptsList.innerHTML = '<div class="empty-state"><p>No matches found.</p></div>';
        }
    }

    async function insertPrompt(text) {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

        if (!tab) {
            console.error("No active tab found");
            return;
        }

        // Use executeScript for robust injection (works even if user didn't refresh)
        try {
            const results = await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                args: [text],
                func: (text) => {
                    // --- Injection Logic Start ---
                    // 0. Ensure the window has focus
                    window.focus();

                    // 1. Try to find the ContentEditable div
                    let editor = document.querySelector('#prompt-textarea');

                    // Fallback 1: ProseMirror class
                    if (!editor) {
                        editor = document.querySelector('.ProseMirror');
                    }

                    // Fallback 2: Generic contenteditable
                    if (!editor) {
                        editor = document.querySelector('div[contenteditable="true"]');
                    }

                    if (editor) {
                        editor.focus();
                        document.execCommand('selectAll', false, null);
                        const success = document.execCommand('insertText', false, text);

                        // Force React sync
                        editor.dispatchEvent(new Event('input', { bubbles: true }));
                        editor.dispatchEvent(new Event('change', { bubbles: true }));

                        return true;
                    }
                    return false;
                    // --- Injection Logic End ---
                }
            });

            // Check the result of the injected function
            const success = results[0] && results[0].result;

            if (!success) {
                throw new Error("Insertion returned false");
            }

        } catch (err) {
            console.log('Injection failed, using fallback clipboard', err);
            // Fallback: Copy to clipboard if injection fails (e.g. restricted page)
            await navigator.clipboard.writeText(text);
            showToast('Copied to Clipboard!');
        }
    }

    function showToast(msg) {
        const toast = document.getElementById('toast');
        toast.textContent = msg;
        toast.classList.remove('hidden');
        setTimeout(() => toast.classList.add('hidden'), 2000);
    }
});
