// DOM Elements
const urlInput = document.getElementById('urlInput');
const pushBtn = document.getElementById('pushBtn');
const popBtn = document.getElementById('popBtn');
const scrapeBtn = document.getElementById('scrapeBtn');
const clearBtn = document.getElementById('clearBtn');
const stackDisplay = document.getElementById('stackDisplay');
const stackSizeEl = document.getElementById('stackSize');
const visitedCountEl = document.getElementById('visitedCount');
const scrapeHistory = document.getElementById('scrapeHistory');
const statusMessage = document.getElementById('statusMessage');

// State
let currentStack = [];

// Initialize
updateUI();

// Event Listeners
pushBtn.addEventListener('click', handlePush);
popBtn.addEventListener('click', handlePop);
scrapeBtn.addEventListener('click', handleScrape);
clearBtn.addEventListener('click', handleClear);
urlInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        handlePush();
    }
});

// Fetch current stack state
async function fetchStackState() {
    try {
        const response = await fetch('/api/stack');
        const data = await response.json();
        currentStack = data.stack;
        updateUI(data);
    } catch (error) {
        showStatus('Failed to fetch stack state', 'error');
    }
}

// Handle Push
async function handlePush() {
    const url = urlInput.value.trim();

    if (!url) {
        showStatus('Please enter a URL', 'error');
        return;
    }

    try {
        const response = await fetch('/api/push', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ url })
        });

        const data = await response.json();

        if (response.ok) {
            currentStack = data.stack;
            updateUI();
            showStatus(data.message, 'success');
            urlInput.value = '';
        } else {
            showStatus(data.error, 'error');
        }
    } catch (error) {
        showStatus('Failed to push URL', 'error');
    }
}

// Handle Pop
async function handlePop() {
    try {
        const response = await fetch('/api/pop', {
            method: 'POST',
        });

        const data = await response.json();

        if (response.ok) {
            // Animate pop
            const topItem = stackDisplay.lastElementChild;
            if (topItem && !topItem.classList.contains('empty-state')) {
                topItem.classList.add('popping');
                await new Promise(resolve => setTimeout(resolve, 300));
            }

            currentStack = data.stack;
            updateUI();
            showStatus(data.message, 'info');
        } else {
            showStatus(data.error, 'error');
        }
    } catch (error) {
        showStatus('Failed to pop URL', 'error');
    }
}

// Handle Scrape
async function handleScrape() {
    if (currentStack.length === 0) {
        showStatus('Stack is empty. Add a URL first.', 'error');
        return;
    }

    scrapeBtn.disabled = true;
    scrapeBtn.innerHTML = '<span class="btn-icon">⏳</span>Scraping...';

    try {
        const response = await fetch('/api/scrape', {
            method: 'POST',
        });

        const data = await response.json();

        if (data.success) {
            // Animate pop of current URL
            const topItem = stackDisplay.lastElementChild;
            if (topItem && !topItem.classList.contains('empty-state')) {
                topItem.classList.add('popping');
                await new Promise(resolve => setTimeout(resolve, 300));
            }

            currentStack = data.stack;
            await fetchStackState(); // Get full state including scrape history
            showStatus(`✓ ${data.message} - Found ${data.links_found} links, added ${data.links_added} to stack`, 'success');

            // Add to history
            if (data.scrape_result) {
                addToHistory(data.scrape_result);
            }
        } else {
            await fetchStackState();
            showStatus(data.message || data.error, 'error');
        }
    } catch (error) {
        showStatus('Failed to scrape URL: ' + error.message, 'error');
    } finally {
        scrapeBtn.disabled = false;
        scrapeBtn.innerHTML = '<span class="btn-icon">🔍</span>Scrape & Discover';
    }
}

// Handle Clear
async function handleClear() {
    if (!confirm('Are you sure you want to clear the entire stack?')) {
        return;
    }

    try {
        const response = await fetch('/api/clear', {
            method: 'POST',
        });

        const data = await response.json();

        if (response.ok) {
            currentStack = [];
            scrapeHistory.innerHTML = '';
            updateUI();
            showStatus(data.message, 'info');
        }
    } catch (error) {
        showStatus('Failed to clear stack', 'error');
    }
}

// Update UI
function updateUI(data) {
    // Update stack display
    if (currentStack.length === 0) {
        stackDisplay.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">📚</div>
                <p>Stack is empty</p>
                <p class="empty-hint">Add a URL to begin</p>
            </div>
        `;
        popBtn.disabled = true;
        scrapeBtn.disabled = true;
    } else {
        stackDisplay.innerHTML = '';
        currentStack.forEach((url, index) => {
            const item = document.createElement('div');
            item.className = 'stack-item';
            item.innerHTML = `
                <div class="stack-item-index">[${currentStack.length - index - 1}] ${index === currentStack.length - 1 ? '← TOP' : ''}</div>
                <div class="stack-item-url">${url}</div>
            `;
            stackDisplay.appendChild(item);
        });
        popBtn.disabled = false;
        scrapeBtn.disabled = false;
    }

    // Update stats
    stackSizeEl.textContent = currentStack.length;

    if (data) {
        visitedCountEl.textContent = data.visited_count || 0;

        // Update scrape history if provided
        if (data.scraped_data && data.scraped_data.length > 0) {
            scrapeHistory.innerHTML = '';
            data.scraped_data.slice().reverse().forEach(item => {
                addToHistory(item, false);
            });
        }
    }
}

// Add to scrape history
function addToHistory(scrapeResult, animate = true) {
    const historyItem = document.createElement('div');
    historyItem.className = 'history-item';
    if (!animate) {
        historyItem.style.animation = 'none';
    }

    historyItem.innerHTML = `
        <div class="history-item-url">${scrapeResult.url}</div>
        <div class="history-item-meta">
            ${scrapeResult.title} • ${scrapeResult.links_found} links found • ${scrapeResult.timestamp}
        </div>
    `;

    scrapeHistory.insertBefore(historyItem, scrapeHistory.firstChild);

    // Keep only last 10 items in display
    while (scrapeHistory.children.length > 10) {
        scrapeHistory.removeChild(scrapeHistory.lastChild);
    }
}

// Show status message
function showStatus(message, type = 'info') {
    statusMessage.textContent = message;
    statusMessage.className = `status-message ${type}`;

    setTimeout(() => {
        statusMessage.style.opacity = '0';
        setTimeout(() => {
            statusMessage.className = 'status-message';
            statusMessage.style.opacity = '1';
        }, 300);
    }, 5000);
}

// Initial load
fetchStackState();