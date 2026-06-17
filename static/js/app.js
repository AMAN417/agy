// Global state
let allUpdates = [];
let filteredUpdates = [];
let selectedUpdateId = null;
let activeCategory = 'all';
let searchQuery = '';
let activePreset = 'standard'; // standard, technical, headline

// DOM Elements
const elements = {
    btnRefresh: document.getElementById('btn-refresh'),
    lastFetchedText: document.getElementById('last-fetched-time'),
    searchInput: document.getElementById('search-input'),
    filterPillsContainer: document.getElementById('filter-pills'),
    feedContainer: document.getElementById('feed-container'),
    totalUpdatesCount: document.getElementById('total-updates-count'),
    featureCount: document.getElementById('feature-count'),
    announcementCount: document.getElementById('announcement-count'),
    deprecationCount: document.getElementById('deprecation-count'),
    tweetEmptyState: document.getElementById('tweet-empty-state'),
    tweetActiveState: document.getElementById('tweet-active-state'),
    tweetTextarea: document.getElementById('tweet-textarea'),
    charCount: document.getElementById('char-count'),
    charProgressRing: document.getElementById('char-progress-ring'),
    btnShareTwitter: document.getElementById('btn-share-twitter'),
    btnCopyTweet: document.getElementById('btn-copy-tweet'),
    presetStandard: document.getElementById('preset-standard'),
    presetTechnical: document.getElementById('preset-technical'),
    presetHeadline: document.getElementById('preset-headline'),
    toast: document.getElementById('toast')
};

// SVG Spinner Icon HTML
const SPINNER_SVG = `<svg viewBox="0 0 24 24"><path d="M12,4a8,8,0,0,1,7.89,6.7A1.53,1.53,0,0,0,21.38,12h0a1.5,1.5,0,0,0,1.48-1.75,11,11,0,0,0-21.72,0A1.5,1.5,0,0,0,2.62,12h0a1.53,1.53,0,0,0,1.49-1.3A8,8,0,0,1,12,4Z"/></svg>`;

// Standard SVG Refresh Icon HTML
const REFRESH_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>`;

// Initialize the dashboard
document.addEventListener('DOMContentLoaded', () => {
    fetchNotes(false);
    setupEventListeners();
});

// Setup click and input event listeners
function setupEventListeners() {
    // Refresh action
    elements.btnRefresh.addEventListener('click', () => {
        fetchNotes(true);
    });

    // Search action
    elements.searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase();
        applyFiltersAndSearch();
    });

    // Textarea editing
    elements.tweetTextarea.addEventListener('input', () => {
        updateCharCount();
    });

    // Preset style draft templates selectors
    elements.presetStandard.addEventListener('click', () => {
        setActivePreset('standard');
    });
    elements.presetTechnical.addEventListener('click', () => {
        setActivePreset('technical');
    });
    elements.presetHeadline.addEventListener('click', () => {
        setActivePreset('headline');
    });

    // Share and copy actions
    elements.btnShareTwitter.addEventListener('click', shareOnTwitter);
    elements.btnCopyTweet.addEventListener('click', copyTweetToClipboard);
}

// Fetch notes from Flask API
async function fetchNotes(force = false) {
    try {
        setLoadingState(true);
        const url = `/api/notes${force ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`Server returned status ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.success) {
            allUpdates = data.updates;
            updateLastFetchedTime(data.last_fetched);
            updateStats();
            renderCategoryFilters();
            applyFiltersAndSearch();
            
            // If data is fetched, auto-select the first update if none is selected
            if (allUpdates.length > 0 && !selectedUpdateId) {
                // Wait for render to complete, then select
                setTimeout(() => {
                    const firstCard = elements.feedContainer.querySelector('.update-card');
                    if (firstCard) {
                        selectUpdate(allUpdates[0].id);
                    }
                }, 100);
            }
            
            if (force) {
                showToast("Release notes refreshed successfully! 🚀");
            }
        } else {
            throw new Error(data.error || "Failed to load release notes");
        }
    } catch (error) {
        console.error("Error fetching release notes:", error);
        showErrorState(error.message);
    } finally {
        setLoadingState(false);
    }
}

// Set UI to loading state
function setLoadingState(isLoading) {
    if (isLoading) {
        elements.btnRefresh.classList.add('loading');
        elements.btnRefresh.disabled = true;
        
        // Show skeleton loader
        elements.feedContainer.innerHTML = Array(5).fill().map(() => `
            <div class="skeleton-card">
                <div class="skeleton-title skeleton-text"></div>
                <div class="skeleton-content-1 skeleton-text"></div>
                <div class="skeleton-content-2 skeleton-text"></div>
                <div class="skeleton-content-3 skeleton-text"></div>
            </div>
        `).join('');
    } else {
        elements.btnRefresh.classList.remove('loading');
        elements.btnRefresh.disabled = false;
    }
}

// Show error state in feed container
function showErrorState(message) {
    elements.feedContainer.innerHTML = `
        <div class="error-message">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
            <h3>Unable to fetch updates</h3>
            <p>${message}</p>
            <button class="btn-refresh" style="margin-top: 1rem;" onclick="fetchNotes(true)">
                ${REFRESH_SVG}
                Try Again
            </button>
        </div>
    `;
}

// Update Last Fetched Timestamp label
function updateLastFetchedTime(timestamp) {
    if (!timestamp) return;
    const date = new Date(timestamp * 1000);
    const formatted = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' ' + date.toLocaleDateString();
    elements.lastFetchedText.textContent = formatted;
}

// Update sidebar stats widgets
function updateStats() {
    elements.totalUpdatesCount.textContent = allUpdates.length;
    
    let features = 0;
    let announcements = 0;
    let deprecations = 0;
    
    allUpdates.forEach(item => {
        if (item.type.toLowerCase() === 'feature') features++;
        else if (item.type.toLowerCase() === 'announcement') announcements++;
        else if (item.type.toLowerCase() === 'deprecation') deprecations++;
    });
    
    elements.featureCount.textContent = features;
    elements.announcementCount.textContent = announcements;
    elements.deprecationCount.textContent = deprecations;
}

// Dynamically build and render Category Filter Pills
function renderCategoryFilters() {
    const counts = { all: allUpdates.length };
    
    allUpdates.forEach(item => {
        counts[item.type] = (counts[item.type] || 0) + 1;
    });
    
    // Ordered categories
    const categories = ['all', 'Feature', 'Announcement', 'Deprecation', 'Changed', 'Fix', 'Update'];
    
    elements.filterPillsContainer.innerHTML = categories.map(cat => {
        const count = counts[cat] || 0;
        // Don't render filter pill if count is 0, except for 'all'
        if (count === 0 && cat !== 'all') return '';
        
        const displayName = cat === 'all' ? 'All Updates' : cat + 's';
        const isActive = activeCategory === cat ? 'active' : '';
        
        return `
            <button class="filter-pill ${isActive}" data-category="${cat}">
                <span>${displayName}</span>
                <span class="badge">${count}</span>
            </button>
        `;
    }).join('');
    
    // Attach event listeners to filters
    elements.filterPillsContainer.querySelectorAll('.filter-pill').forEach(pill => {
        pill.addEventListener('click', () => {
            elements.filterPillsContainer.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            activeCategory = pill.dataset.category;
            applyFiltersAndSearch();
        });
    });
}

// Filter and Search notes
function applyFiltersAndSearch() {
    filteredUpdates = allUpdates.filter(item => {
        const matchesCategory = activeCategory === 'all' || item.type === activeCategory;
        const matchesSearch = searchQuery === '' || 
            item.title.toLowerCase().includes(searchQuery) ||
            item.type.toLowerCase().includes(searchQuery) ||
            item.text.toLowerCase().includes(searchQuery);
            
        return matchesCategory && matchesSearch;
    });
    
    renderFeed();
}

// Render filtered notes inside feed list
function renderFeed() {
    if (filteredUpdates.length === 0) {
        elements.feedContainer.innerHTML = `
            <div class="empty-tweet-state" style="padding: 5rem 2rem;">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                    <circle cx="11" cy="11" r="8"></circle>
                    <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                </svg>
                <p>No release notes matches your criteria.</p>
            </div>
        `;
        return;
    }
    
    elements.feedContainer.innerHTML = filteredUpdates.map(item => {
        const isSelected = item.id === selectedUpdateId ? 'selected' : '';
        // Render raw markup if present, safely escape or render content
        return `
            <div class="update-card ${isSelected}" data-id="${item.id}" data-category="${item.type}">
                <div class="select-indicator">
                    <svg viewBox="0 0 24 24">
                        <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                </div>
                <div class="card-header">
                    <span class="card-date">${item.date}</span>
                    <span class="card-badge">${item.type}</span>
                </div>
                <div class="card-content">
                    ${item.html}
                </div>
            </div>
        `;
    }).join('');
    
    // Card select handlers
    elements.feedContainer.querySelectorAll('.update-card').forEach(card => {
        card.addEventListener('click', () => {
            selectUpdate(card.dataset.id);
        });
    });
}

// Select an update card and draft tweet
function selectUpdate(id) {
    selectedUpdateId = id;
    
    // Toggle active class on cards
    elements.feedContainer.querySelectorAll('.update-card').forEach(card => {
        if (card.dataset.id === id) {
            card.classList.add('selected');
        } else {
            card.classList.remove('selected');
        }
    });
    
    const item = allUpdates.find(u => u.id === id);
    if (!item) return;
    
    // Toggle sidebar states
    elements.tweetEmptyState.style.display = 'none';
    elements.tweetActiveState.style.display = 'flex';
    
    // Generate draft
    draftTweet();
}

// Set active style template preset
function setActivePreset(preset) {
    activePreset = preset;
    
    // Update pills active states
    elements.presetStandard.classList.remove('active');
    elements.presetTechnical.classList.remove('active');
    elements.presetHeadline.classList.remove('active');
    
    if (preset === 'standard') elements.presetStandard.classList.add('active');
    else if (preset === 'technical') elements.presetTechnical.classList.add('active');
    else if (preset === 'headline') elements.presetHeadline.classList.add('active');
    
    draftTweet();
}

// Truncate text cleanly at word boundaries
function truncateText(text, maxLen) {
    if (text.length <= maxLen) return text;
    let truncated = text.substring(0, maxLen);
    const lastSpace = truncated.lastIndexOf(' ');
    if (lastSpace > maxLen * 0.7) {
        truncated = truncated.substring(0, lastSpace);
    }
    return truncated.trim() + '...';
}

// Generate the draft tweet based on template and selection
function draftTweet() {
    const item = allUpdates.find(u => u.id === selectedUpdateId);
    if (!item) return;
    
    const date = item.date;
    const type = item.type;
    const link = item.link;
    
    // Clean text by collapsing multiple spaces and newlines
    let cleanText = item.text.replace(/\s+/g, ' ').trim();
    
    // We want the text to fit within 280 character constraints.
    // Twitter counts the link as 23 characters.
    // Length of non-content parts:
    // Standard: "BigQuery Update (" + date + "):\n\n" + link + " #BigQuery #GoogleCloud" -> ~80 chars + 23 = 103 chars
    // Leaving around 170 chars for content.
    let textDraft = '';
    
    if (activePreset === 'standard') {
        const bodyContent = truncateText(cleanText, 160);
        textDraft = `BigQuery Update (${date}):\n${bodyContent}\n\nRead more: ${link} #BigQuery #GoogleCloud`;
    } else if (activePreset === 'technical') {
        const bodyContent = truncateText(cleanText, 150);
        textDraft = `🛠️ BigQuery ${type} (${date}):\n${bodyContent}\n\nDetails: ${link} #GCP #DataAnalytics`;
    } else if (activePreset === 'headline') {
        const bodyContent = truncateText(cleanText, 160);
        textDraft = `🚨 BigQuery Release note | ${date}\n\n${bodyContent}\n\n🔗 ${link} #BigQuery`;
    }
    
    elements.tweetTextarea.value = textDraft;
    
    // Update live Twitter preview
    updateTwitterPreviewText(textDraft);
    updateCharCount();
}

// Update Twitter preview element
function updateTwitterPreviewText(text) {
    const previewText = document.getElementById('twitter-preview-text');
    if (!previewText) return;
    
    // Parse text and style links / hashtags
    let formatted = text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        // Format links
        .replace(/(https?:\/\/[^\s]+)/g, '<span style="color: #1d9bf0; cursor: pointer;">$1</span>')
        // Format hashtags
        .replace(/(#[a-zA-Z0-9_]+)/g, '<span style="color: #1d9bf0; cursor: pointer;">$1</span>');
        
    previewText.innerHTML = formatted;
}

// Accurate Twitter character count logic (Treats URLs as 23 chars)
function getTwitterCharCount(text) {
    const urlRegex = /https?:\/\/[^\s]+/g;
    let urlLengthDiff = 0;
    let match;
    while ((match = urlRegex.exec(text)) !== null) {
        urlLengthDiff += match[0].length - 23;
    }
    return text.length - urlLengthDiff;
}

// Update character counter widget and circular progress
function updateCharCount() {
    const text = elements.tweetTextarea.value;
    const charLen = getTwitterCharCount(text);
    
    // Render counter string
    elements.charCount.textContent = `${charLen}/280`;
    
    // Update active user preview box dynamically as they edit
    updateTwitterPreviewText(text);
    
    // Circular Ring parameters
    const circle = elements.charProgressRing;
    const radius = 9;
    const circumference = 2 * Math.PI * radius;
    
    // Circle CSS adjustments
    circle.style.strokeDasharray = circumference;
    
    const percentage = Math.min(charLen / 280, 1);
    const offset = circumference - (percentage * circumference);
    circle.style.strokeDashoffset = offset;
    
    // Warning thresholds color changes
    const remaining = 280 - charLen;
    
    // Reset classes
    elements.charCount.className = 'char-counter';
    circle.classList.remove('warning', 'danger');
    
    if (remaining < 0) {
        elements.charCount.classList.add('danger');
        circle.style.stroke = 'var(--accent-rose)';
        elements.btnShareTwitter.disabled = true;
    } else if (remaining <= 20) {
        elements.charCount.classList.add('warning');
        circle.style.stroke = 'var(--accent-amber)';
        elements.btnShareTwitter.disabled = false;
    } else {
        circle.style.stroke = 'var(--accent-blue)';
        elements.btnShareTwitter.disabled = false;
    }
    
    // If text is completely empty, disable share
    if (text.trim().length === 0) {
        elements.btnShareTwitter.disabled = true;
    }
}

// Share text on Twitter
function shareOnTwitter() {
    const text = elements.tweetTextarea.value;
    const charLen = getTwitterCharCount(text);
    if (charLen > 280) {
        showToast("Tweet exceeds the 280-character limit! ⚠️");
        return;
    }
    
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
}

// Copy tweet draft text to clipboard
function copyTweetToClipboard() {
    const text = elements.tweetTextarea.value;
    navigator.clipboard.writeText(text).then(() => {
        showToast("Tweet text copied to clipboard! 📋");
    }).catch(err => {
        console.error("Failed to copy text:", err);
        showToast("Failed to copy tweet ❌");
    });
}

// Display float toast message
function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add('show');
    
    setTimeout(() => {
        elements.toast.classList.remove('show');
    }, 3000);
}
