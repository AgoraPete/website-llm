/**
 * UI Manager
 * Handles all UI interactions and message display
 */

export class UIManager {
    constructor() {
        this.messagesArea = document.getElementById('messages');
        this.inputArea = document.getElementById('query-input');
        this.submitBtn = document.getElementById('query-button');
        this.sourceDrawer = document.getElementById('source-drawer');
        this.sourcesList = document.getElementById('sources-list');
    }

    /**
     * Add a user message to the chat
     */
    addUserMessage(text) {
        const messageEl = document.createElement('div');
        messageEl.className = 'message user';
        messageEl.innerHTML = `
            <div class="message-content">${this._escapeHtml(text)}</div>
        `;
        this.messagesArea.appendChild(messageEl);
        this._scrollToBottom();
    }

    /**
     * Add an assistant message to the chat
     */
    addAssistantMessage(text, sources = null, confidence = null, suggestedQuery = null, elapsed = null) {
        const messageEl = document.createElement('div');
        messageEl.className = 'message assistant';

        let html = `<div class="message-content">`;

        // Format the text with inline citations
        html += this._formatAnswerWithCitations(text, sources);

        // Add suggested query if provided
        if (suggestedQuery) {
            html += `<div style="margin-top: 1rem; padding-top: 1rem; border-top: 1px solid rgba(0,0,0,0.1);">
                <strong>Suggested:</strong> <em>"${this._escapeHtml(suggestedQuery)}"</em>
            </div>`;
        }

        // Add generation timer + confidence on same line
        const metaParts = [];
        if (elapsed !== null) {
            metaParts.push(`<span class="generation-timer">⚡ ${elapsed}s</span>`);
        }
        if (confidence) {
            metaParts.push(`<span class="confidence-badge ${this._getConfidenceClass(confidence)}">${this._getConfidenceText(confidence)}</span>`);
        }
        if (metaParts.length > 0) {
            html += `<div class="message-meta">${metaParts.join('')}</div>`;
        }

        // List sources inline in the message
        if (sources && sources.length > 0) {
            html += '<div class="message-sources">';
            for (const source of sources) {
                html += `<div class="message-source">[${source.number}] ${this._escapeHtml(source.title)}</div>`;
            }
            html += '</div>';
        }

        html += `</div>`;

        messageEl.innerHTML = html;
        this.messagesArea.appendChild(messageEl);

        // Add click handlers for citations
        if (sources && sources.length > 0) {
            const citationLinks = messageEl.querySelectorAll('[data-citation]');
            citationLinks.forEach(link => {
                link.addEventListener('click', (e) => {
                    e.preventDefault();
                    const idx = parseInt(link.dataset.citation);
                    this.showSource(sources[idx]);
                });
            });
        }

        // Push sources to the drawer
        if (sources && sources.length > 0) {
            this._pushSourcesToDrawer(sources);
        }

        this._scrollToBottom();
    }

    _pushSourcesToDrawer(sources) {
        this.sourcesList.innerHTML = '';
        for (const source of sources) {
            const sourceEl = document.createElement('div');
            sourceEl.className = 'source-item';
            sourceEl.innerHTML = `
                <div class="source-title">[${source.number}] ${this._escapeHtml(source.title)}</div>
                <div class="source-meta">
                    <span><strong>Source:</strong> ${this._escapeHtml(source.source)}</span>
                    <span><strong>Date:</strong> ${this._escapeHtml(source.date)}</span>
                </div>
                <div class="source-snippet">
                    ${this._escapeHtml(source.snippet)}...
                </div>
            `;
            this.sourcesList.appendChild(sourceEl);
        }
        this.openSourceDrawer();
    }

    /**
     * Format answer text with inline citations
     * @private
     */
    _formatAnswerWithCitations(text, sources) {
        let html = this._escapeHtml(text);

        // Convert markdown to HTML
        html = this._renderMarkdown(html);

        // Replace citation numbers with clickable links
        const citationRegex = /\[(\d+)\]/g;
        html = html.replace(citationRegex, (match, num) => {
            const idx = parseInt(num) - 1;
            if (sources && idx < sources.length) {
                return `<span class="citation-link" data-citation="${idx}"><sup>[${num}]</sup></span>`;
            }
            return match;
        });

        return html;
    }

    /**
     * Lightweight markdown → HTML renderer
     * @private
     */
    _renderMarkdown(text) {
        // Bold
        text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        // Italic (won't match **bold** or * bullet lines)
        text = text.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

        // Bullet lists: group consecutive * or - lines into <ul>
        const lines = text.split('\n');
        const result = [];
        let inList = false;
        for (let i = 0; i < lines.length; i++) {
            const bulletMatch = lines[i].match(/^(\s*)[*\-]\s+(.*)$/);
            if (bulletMatch) {
                if (!inList) {
                    result.push('<ul>');
                    inList = true;
                }
                result.push(`<li>${bulletMatch[2]}</li>`);
            } else {
                if (inList) {
                    result.push('</ul>');
                    inList = false;
                }
                result.push(lines[i]);
            }
        }
        if (inList) result.push('</ul>');
        text = result.join('\n');

        // Strip newlines immediately around list tags
        text = text.replace(/\n(?=<\/?[uo]l)/g, '');
        text = text.replace(/(?<=<\/?[uo]l>)\n/g, '');

        // Paragraphs: blank lines separate paragraphs
        text = text.replace(/\n\s*\n/g, '</p><p>');
        // Single newlines within a paragraph
        text = text.replace(/\n/g, '<br>');

        // Wrap in paragraph if not already wrapped
        if (!text.startsWith('<')) {
            text = `<p>${text}</p>`;
        }

        return text;
    }

    /**
     * Show source in the drawer
     */
    showSource(source) {
        this.openSourceDrawer();

        const sourceEl = document.createElement('div');
        sourceEl.className = 'source-item';
        sourceEl.innerHTML = `
            <div class="source-title">[${source.number}] ${this._escapeHtml(source.title)}</div>
            <div class="source-meta">
                <span>📁 <strong>Source:</strong> ${this._escapeHtml(source.source)}</span>
                <span>📅 <strong>Date:</strong> ${this._escapeHtml(source.date)}</span>
            </div>
            <div class="source-snippet">
                ${this._escapeHtml(source.snippet)}...
            </div>
        `;

        this.sourcesList.appendChild(sourceEl);
    }

    /**
     * Open the source drawer
     */
    openSourceDrawer() {
        this.sourceDrawer.classList.remove('closed');
    }

    /**
     * Close the source drawer
     */
    closeSourceDrawer() {
        this.sourceDrawer.classList.add('closed');
    }

    /**
     * Enable input for queries
     */
    enableInput() {
        this.inputArea.disabled = false;
        this.submitBtn.disabled = false;
    }

    /**
     * Disable input (during processing)
     */
    disableInput() {
        this.inputArea.disabled = true;
        this.submitBtn.disabled = true;
    }

    /**
     * Set loading state
     */
    setLoading(isLoading) {
        if (isLoading) {
            this.disableInput();
            this.submitBtn.innerHTML = '<span class="loading-spinner"></span>Processing...';
        } else {
            this.enableInput();
            this.submitBtn.textContent = 'Send';
        }
    }

    showThinking() {
        this._thinkingEl = document.createElement('div');
        this._thinkingEl.className = 'message assistant thinking';
        this._thinkingEl.innerHTML = '<div class="message-content"><span class="thinking-dots">Thinking<span class="dot">.</span><span class="dot">.</span><span class="dot">.</span></span></div>';
        this.messagesArea.appendChild(this._thinkingEl);
        this._scrollToBottom();
    }

    hideThinking() {
        if (this._thinkingEl) {
            this._thinkingEl.remove();
            this._thinkingEl = null;
        }
    }

    /**
     * Set status indicator
     */
    setStatus(elementId, text, status) {
        const el = document.getElementById(elementId);
        if (el) {
            el.textContent = text;
            el.className = `status-indicator ${status}`;
        }
    }

    /**
     * Update model loading progress
     */
    updateModelProgress(message) {
        const modelStatus = document.getElementById('model-status');
        if (modelStatus) {
            modelStatus.textContent = message;
            modelStatus.className = 'status-indicator loading';
            modelStatus.style.cssText = '';
        }
        console.log(`📦 ${message}`);
    }

    /**
     * Update download progress with visual bar
     */
    updateDownloadProgress(progress) {
        const modelStatus = document.getElementById('model-status');
        if (!modelStatus) return;

        const percent = progress.percent;
        const loaded = progress.loaded;
        const total = progress.total;
        const file = progress.currentFile;

        modelStatus.textContent = `📥 ${percent}% (${loaded.toFixed(1)}/${total.toFixed(1)}MB)`;
        modelStatus.className = 'status-indicator loading';
        modelStatus.style.cssText = '';

        console.log(`📥 ${percent}% (${loaded.toFixed(1)}MB/${total.toFixed(1)}MB) - ${file}`);
    }

    /**
     * Log a message to console and UI
     */
    log(message) {
        console.log(message);
    }

    /**
     * Show an error message
     */
    showError(message) {
        // Log to console
        console.error(`UI Error: ${message}`);

        const errorEl = document.createElement('div');
        errorEl.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #ef4444;
            color: white;
            padding: 1.5rem;
            border-radius: 8px;
            max-width: 500px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.2);
            z-index: 10000;
            font-size: 0.95rem;
            line-height: 1.5;
            border-left: 4px solid #dc2626;
        `;
        
        errorEl.innerHTML = `
            <div style="font-weight: 600; margin-bottom: 0.5rem;">❌ Error</div>
            <div>${message}</div>
            <div style="font-size: 0.85rem; margin-top: 0.75rem; opacity: 0.9;">
                Check browser console (F12) for details
            </div>
        `;
        
        document.body.appendChild(errorEl);

        // Keep error visible longer
        setTimeout(() => {
            errorEl.style.opacity = '0.5';
        }, 10000);

        setTimeout(() => {
            errorEl.remove();
        }, 15000);
    }

    /**
     * Show a loading error during initialization
     */
    showInitializationError(message) {
        const messageEl = document.getElementById('messages');
        if (messageEl) {
            messageEl.innerHTML = `
                <div style="padding: 2rem; text-align: center; color: #ef4444;">
                    <div style="font-size: 3rem; margin-bottom: 1rem;">❌</div>
                    <h2 style="margin-bottom: 1rem;">Failed to Initialize</h2>
                    <p style="margin-bottom: 1.5rem;">${message}</p>
                    <div style="background: #f3f4f6; padding: 1rem; border-radius: 8px; text-align: left; font-family: monospace; font-size: 0.85rem; color: #111827;">
                        <strong>Troubleshooting:</strong><br>
                        1. Open browser console (F12 → Console tab)<br>
                        2. Look for error messages starting with ❌<br>
                        3. Check if model files are being downloaded<br>
                        4. Verify server is running correctly<br>
                        5. Try refreshing the page
                    </div>
                </div>
            `;
        }
    }

    /**
     * Helper: Get confidence class
     * @private
     */
    _getConfidenceClass(confidence) {
        if (confidence === 'high') return 'high';
        if (confidence === 'low') return 'low';
        return 'medium';
    }

    /**
     * Helper: Get confidence text
     * @private
     */
    _getConfidenceText(confidence) {
        const texts = {
            high: '✓ High confidence',
            medium: '~ Medium confidence',
            low: '✗ Low confidence',
            'Refused': '⚠ Request refused',
            'Error': '✗ Error occurred'
        };
        return texts[confidence] || confidence;
    }

    /**
     * Create a streaming message element that updates as tokens arrive
     * @returns {{ update: function, finalize: function }}
     */
    createStreamingMessage() {
        const messageEl = document.createElement('div');
        messageEl.className = 'message assistant streaming hidden';
        const contentEl = document.createElement('div');
        contentEl.className = 'message-content';
        messageEl.appendChild(contentEl);
        this.messagesArea.appendChild(messageEl);
        this._scrollToBottom();

        let accumulated = '';
        let hasStarted = false;

        return {
            append: (token) => {
                if (!hasStarted) {
                    hasStarted = true;
                    messageEl.classList.remove('hidden');
                }
                accumulated += token;
                contentEl.innerHTML = this._renderMarkdown(this._escapeHtml(accumulated));
                this._scrollToBottom();
            },
            finalize: (sources, confidence, elapsed) => {
                messageEl.classList.remove('streaming');
                let html = contentEl.innerHTML;

                const metaParts = [];
                if (elapsed !== null) {
                    metaParts.push(`<span class="generation-timer">⚡ ${elapsed}s</span>`);
                }
                if (confidence) {
                    metaParts.push(`<span class="confidence-badge ${this._getConfidenceClass(confidence)}">${this._getConfidenceText(confidence)}</span>`);
                }
                if (metaParts.length > 0) {
                    html += `<div class="message-meta">${metaParts.join('')}</div>`;
                }

                if (sources && sources.length > 0) {
                    html += '<div class="message-sources">';
                    for (const source of sources) {
                        html += `<div class="message-source">[${source.number}] ${this._escapeHtml(source.title)}</div>`;
                    }
                    html += '</div>';
                    this._pushSourcesToDrawer(sources);
                }

                contentEl.innerHTML = html;
                this._scrollToBottom();
            },
            remove: () => {
                messageEl.remove();
            }
        };
    }

    /**
     * Helper: Escape HTML
     * @private
     */
    _escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    /**
     * Helper: Scroll to bottom of messages
     * @private
     */
    _scrollToBottom() {
        this.messagesArea.scrollTop = this.messagesArea.scrollHeight;
    }
}
