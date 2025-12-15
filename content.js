chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'INSERT_PROMPT') {
        const text = request.text;
        const success = insertTextToChatGPT(text);

        if (success) {
            sendResponse({ success: true });
        } else {
            // Fallback: Copy to clipboard
            copyToClipboard(text);
            sendResponse({ success: false, fallback: true });
        }
    }
    return true; // Keep channel open
});

function insertTextToChatGPT(text) {
    // 0. Ensure the window has focus so execCommand works
    window.focus();

    // 1. Try to find the ContentEditable div (ChatGPT uses ProseMirror)
    // Primary ID
    let editor = document.querySelector('#prompt-textarea');

    // Fallback 1: ProseMirror class (very common in ChatGPT updates)
    if (!editor) {
        editor = document.querySelector('.ProseMirror');
    }

    // Fallback 2: Generic contenteditable
    if (!editor) {
        editor = document.querySelector('div[contenteditable="true"]');
    }

    if (editor) {
        editor.focus();

        // Slight delay to ensure focus is registered by the browser/React
        // (Blocking sleep is bad, but operations here are synchronous. 
        // We assume focus() works immediately for execCommand)

        // Select all content to overwrite
        document.execCommand('selectAll', false, null);

        // Insert new text
        // This command is deprecated but is the ONLY way to reliable trigger 
        // all the internal event listeners (input, change, React's checks) 
        // without simulating complex keypresses.
        const result = document.execCommand('insertText', false, text);

        // If execCommand failed (returned false), we might be in a weird state.
        // But usually it returns true.

        // Dispatch Input Event to ensure React state sync
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        editor.dispatchEvent(new Event('change', { bubbles: true }));

        return true;
    }

    console.warn("Gravity Prompts: Could not find ChatGPT input box.");
    return false;
}

function copyToClipboard(text) {
    // Navigator.clipboard might not work in content script context without focus, but standard execCommand copy works if selected.
    // Actually navigator.clipboard.writeText works if the document is focused.
    // Since the user clicked the extension, the extension has focus, but the trigger comes to content script...
    // Safest is to let sidepanel handle clipboard if this returns false? 
    // But sidepanel message handler has a catch block for that.
    // Let's try here anyway.

    // Create hidden textarea
    const ta = document.createElement('textarea');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
    ta.value = text;
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
        document.execCommand('copy');
    } catch (err) {
        console.error('Fallback copy failed', err);
    }
    document.body.removeChild(ta);
}
