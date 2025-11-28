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

    function trackClick(documentType, documentName, meetingName, slug = null) {
        const { clientId, userEmail } = getClientData();
        const timestamp = Date.now();
        const recentKey = `${clientId}-${documentType}-${documentName}`;
        
        if (trackingDebounce[recentKey] && (timestamp - trackingDebounce[recentKey]) < 1000) {
            return;
        }
        
        trackingDebounce[recentKey] = timestamp;
        
        const payload = {
            documentType: documentType,
            documentName: documentName,
            meetingName: meetingName || 'Unknown Meeting',
            userId: clientId,
            userEmail: userEmail,
            slug: slug,
            source: 'tab-interface'
        };
        
        console.log('🚀 Sending to backend:', payload);
        
        fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        }).catch(error => {
            console.error('❌ Error sending to backend:', error);
        });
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
                } else if (text.toLowerCase().includes('minutes / agenda') || text.toLowerCase().includes('agenda / minutes')) {
                    documentType = 'both';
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
            { ids: ['min-agenda', 'min-agenda-t'], type: 'both' }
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
                        
                        if (config.type === 'agenda') {
                            // For agenda clicks, get meeting name and slug
                            console.log('🎯 Processing agenda click for element:', this);
                            const meetingName = getMeetingName(this);
                            const slug = getSlug(this);
                            console.log('📊 Agenda click data - Meeting Name:', meetingName, 'Slug:', slug, 'Text:', text);
                            trackClick('agenda', text, meetingName, slug);
                        } else if (config.type === 'minutes') {
                            // For minutes clicks, get meeting name and slug
                            console.log('🎯 Processing minutes click for element:', this);
                            const meetingName = getMeetingName(this);
                            const slug = getSlug(this);
                            console.log('📊 Minutes click data - Meeting Name:', meetingName, 'Slug:', slug, 'Text:', text);
                            trackClick('minutes', text, meetingName, slug);
                        } else if (config.type === 'both') {
                            // For both clicks, get meeting name and slug
                            console.log('🎯 Processing both click for element:', this);
                            const meetingName = getMeetingName(this);
                            const slug = getSlug(this);
                            console.log('📊 Both click data - Meeting Name:', meetingName, 'Slug:', slug, 'Text:', text);
                            trackClick('both', text, meetingName, slug);
                        } else {
                            trackDocumentClick(config.type, text, 'Tab Content');
                        }
                    });
                });
            });
        });
    });
    
    // Helper function to extract meeting name from context
    function getMeetingName(element) {
        console.log('🔍 getMeetingName called for element:', element);
        
        // First, try to find the closest parent container that might contain the meeting info
        let container = element.closest('div, section, article, li, tr, td');
        console.log('🔍 Starting search from container:', container);
        
        // Walk up the DOM tree to find the meeting name
        while (container && container !== document.body) {
            console.log('🔍 Checking container:', container);
            
            // Look for getname element in this container
            let nameElement = container.querySelector('#getname, #getname-t');
            if (nameElement) {
                const name = nameElement.textContent.trim();
                console.log('✅ Found meeting name in container:', name);
                return name;
            }
            
            // Also check if this container itself has the meeting name
            if (container.textContent && container.textContent.includes('Board of')) {
                const text = container.textContent.trim();
                if (text.includes('Board of Directors') || text.includes('Board of Engineers')) {
                    console.log('✅ Found meeting name in container text:', text);
                    return text;
                }
            }
            
            container = container.parentElement;
        }
        
        // Fallback: search entire document for getname
        const nameElement = document.querySelector('#getname');
        if (nameElement) {
            const name = nameElement.textContent.trim();
            console.log('✅ Found meeting name by fallback ID:', name);
            return name;
        }
        
        console.log('❌ No meeting name found');
        return 'Unknown Meeting';
    }
    
    // Helper function to extract slug from context
    function getSlug(element) {
        console.log('🔍 getSlug called for element:', element);
        
        // First, let's see what slug elements exist in the document
        const allSlugElements = document.querySelectorAll('#name-slug, #name-slug-t, .name-slug , .name-slug1');
        console.log('🔍 All slug elements found in document:', allSlugElements.length);
        allSlugElements.forEach((el, index) => {
            console.log(`🔍 Slug element ${index + 1}:`, el.id, el.className, el.textContent.trim());
        });
        
        // First, try to find the closest parent container that might contain the slug
        let container = element.closest('div, section, article, li, tr, td');
        console.log('🔍 Starting slug search from container:', container);
        
        // Walk up the DOM tree to find the slug
        let depth = 0;
        while (container && container !== document.body && depth < 10) {
            console.log(`🔍 Checking container at depth ${depth}:`, container);
            console.log('🔍 Container HTML:', container.outerHTML.substring(0, 200) + '...');
            
            // Look for name-slug element in this container
            let slugElement = container.querySelector('#name-slug, #name-slug-t');
            if (slugElement) {
                const slug = slugElement.textContent.trim();
                console.log('✅ Found slug in container:', slug);
                return slug;
            }
            
            // Also check for slug in data attributes
            const slug = container.getAttribute('data-slug') || container.getAttribute('data-name-slug');
            if (slug) {
                console.log('✅ Found slug in data attribute:', slug);
                return slug;
            }
            
            // Check if this container has any text that looks like a slug
            const containerText = container.textContent;
            if (containerText && containerText.includes('-') && containerText.match(/\d+/)) {
                console.log('🔍 Container has slug-like text:', containerText.trim());
            }
            
            container = container.parentElement;
            depth++;
        }
        
        // Try to find slug by looking for elements near the clicked element
        console.log('🔍 Trying to find slug near clicked element...');
        const nearbyElements = element.parentElement.querySelectorAll('*');
        for (let nearbyEl of nearbyElements) {
            if (nearbyEl.id === 'name-slug' || nearbyEl.id === 'name-slug-t' || nearbyEl.classList.contains('name-slug')) {
                const slug = nearbyEl.textContent.trim();
                console.log('✅ Found slug near clicked element:', slug);
                return slug;
            }
        }
        
        // Fallback: search entire document for name-slug
        console.log('🔍 Fallback: searching entire document...');
        const slugElement = document.querySelector('#name-slug, #name-slug-t');
        if (slugElement) {
            const slug = slugElement.textContent.trim();
            console.log('✅ Found slug by fallback ID:', slug);
            return slug;
        }
        
        // Try to find by class name as final fallback
        const classSlugElement = document.querySelector('.name-slug');
        if (classSlugElement) {
            const slug = classSlugElement.textContent.trim();
            console.log('✅ Found slug by class:', slug);
            return slug;
        }
        
        console.log('❌ No slug found after all attempts');
        return null;
    }

    window.trackTabClick = trackTabClick;
    window.trackDocumentClick = trackDocumentClick;
    window.trackClick = trackClick;
})();