// Tab-based Click Tracking for BIAW Minutes and Agendas
// Specifically designed for #agendaTab and similar tab interfaces

(function() {
    'use strict';
    
    // Configuration
    const API_URL = 'https://biaw-member-test.onrender.com/track-click';
    
    // Debounce tracking to prevent multiple calls
    const trackingDebounce = {};
    let isTracking = false;
    
    // Get client ID and email from Memberstack
    function getClientData() {
        let clientId = null;
        let userEmail = null;
        
        try {
            const msMemData = localStorage.getItem('_ms-mem');
            if (msMemData) {
                const msData = JSON.parse(msMemData);
                clientId = msData.id;
                userEmail = msData.auth?.email;
            }
        } catch (error) {
            // Silent error handling
        }
        
        // Fallback for client ID
        if (!clientId || clientId === 'null' || clientId === 'undefined') {
            clientId = localStorage.getItem('biaw_client_id');
            if (!clientId) {
                clientId = 'user_' + Math.random().toString(36).substr(2, 9);
                localStorage.setItem('biaw_client_id', clientId);
            }
        }
        
        return { clientId, userEmail };
    }

    function trackClick(documentType, documentName, meetingName) {
        const { clientId, userEmail } = getClientData();
        const timestamp = Date.now();
        const recentKey = `${clientId}-${documentType}-${documentName}`;
        
        if (trackingDebounce[recentKey] && (timestamp - trackingDebounce[recentKey]) < 1000) {
            return;
        }
        
        trackingDebounce[recentKey] = timestamp;
        
        fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                documentType: documentType,
                documentName: documentName,
                meetingName: meetingName || 'Unknown Meeting',
                userId: clientId,
                userEmail: userEmail,
                source: 'tab-interface'
            })
        }).catch(error => {});
    }
    
    function trackTabClick(tabId, tabName) {
        trackClick('tab', tabName, 'Tab Navigation');
    }
    
    function trackDocumentClick(documentType, documentName, meetingName) {
        if (documentType === 'agenda' || documentType === 'minutes') {
            trackClick(documentType, documentName, meetingName);
        }
    }
    
    if (window.biawTrackingInitialized) return;
    window.biawTrackingInitialized = true;

    document.addEventListener('DOMContentLoaded', function() {
        const agendaTab = document.getElementById('agendaTab');
        if (agendaTab) {
            let isTabTracked = false;
            agendaTab.addEventListener('click', function(e) {
                if (isTabTracked) return;
                isTabTracked = true;
                trackTabClick('agendaTab', 'Agenda Tab');
                setTimeout(() => { isTabTracked = false; }, 2000);
            });
        }
        const allTabs = document.querySelectorAll('[id*="tab"], [id*="Tab"]');
        allTabs.forEach(tab => {
            if (tab.id !== 'agendaTab') {
                tab.addEventListener('click', function() {
                    trackTabClick(tab.id, tab.textContent || tab.innerText || tab.id);
                });
            }
        });
        const agendaMinutesLinks = document.querySelectorAll('a[href*="agenda"], a[href*="minutes"], a[href*="Agenda"], a[href*="Minutes"]');
        console.log('Found agenda/minutes links:', agendaMinutesLinks.length);
        agendaMinutesLinks.forEach(link => {
            let isLinkTracked = false;
            link.addEventListener('click', function(e) {
                if (isLinkTracked || this.id === 'agendaTab' || this.closest('#agendaTab') || this === document.getElementById('agendaTab')) return;
                
                const href = this.href.toLowerCase();
                const text = this.textContent.trim();
                console.log('Link clicked:', { href, text });
                let documentType = null;
                
                if (href.includes('agenda') || text.toLowerCase().includes('agenda')) {
                    documentType = 'agenda';
                } else if (href.includes('minutes') || text.toLowerCase().includes('minutes')) {
                    documentType = 'minutes';
                }
                
                if (documentType) {
                    console.log('Tracking link:', documentType, text);
                    isLinkTracked = true;
                    if (documentType === 'both') {
                        trackClick('both', text, 'Tab Content');
                    } else {
                        trackDocumentClick(documentType, text, 'Tab Content');
                    }
                    setTimeout(() => { isLinkTracked = false; }, 2000);
                } else {
                    console.log('No document type detected for link:', text);
                }
            });
        });
        const trackingConfig = [
            { ids: ['agenda', 'agenda-t'], type: 'agenda' },
            { ids: ['minutes', 'minutes-t'], type: 'minutes' },
            { ids: ['min-agenda', 'min-agenda-t'], type: 'both' },
            { ids: ['getname', 'getname-t'], type: 'name' }
        ];
        
        // Track ALL elements with these IDs (not just the first one)
        trackingConfig.forEach(config => {
            config.ids.forEach(id => {
                // Use querySelectorAll to find ALL elements with this ID
                const elements = document.querySelectorAll(`#${id}`);
                console.log(`Found ${elements.length} elements with ID: ${id}`);
                
                elements.forEach((element, index) => {
                    console.log(`Setting up tracking for element ${index + 1} with ID: ${id}`);
                    element.addEventListener('click', function() {
                        const text = this.textContent.trim();
                        console.log('Clicked element:', id, 'Text:', text);
                        if (config.type === 'both') {
                            trackClick('both', text, 'Tab Content');
                        } else if (config.type === 'name') {
                            trackClick('name', text, 'Name Field');
                        } else {
                            trackDocumentClick(config.type, text, 'Tab Content');
                        }
                    });
                });
            });
        });
    });
    
    window.trackTabClick = trackTabClick;
    window.trackDocumentClick = trackDocumentClick;
    window.trackClick = trackClick;
})();