// Background Service Worker for Shining Tab
// Creates browser context menu for adding current page as shortcut

chrome.runtime.onInstalled.addListener(() => {
    // Create context menu
    chrome.contextMenus.create({
        id: 'shining-tab-parent',
        title: 'Shining Tab',
        contexts: ['page'],
        documentUrlPatterns: ['http://*/*', 'https://*/*']
    });

    chrome.contextMenus.create({
        id: 'add-to-shining-tab',
        parentId: 'shining-tab-parent',
        title: '添加此网页',
        contexts: ['page'],
        documentUrlPatterns: ['http://*/*', 'https://*/*']
    });
});

// Handle context menu click
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'add-to-shining-tab' && tab) {
        // Store pending shortcut data
        const shortcutData = {
            url: tab.url || '',
            title: tab.title || '',
            timestamp: Date.now()
        };

        chrome.storage.local.set({ pendingShortcut: shortcutData }, () => {
            // Open new tab (which will show Shining Tab and process the pending shortcut)
            chrome.tabs.create({ url: 'chrome://newtab' });
        });
    }
});
