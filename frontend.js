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


// POST /track-click - Track clicks on minutes and agendas
exports.trackClick = async (req, res) => {
    try {
          const { documentType, documentName, meetingName, userId, userEmail } = req.body;
          
          // Validate required fields
          if (!documentType || !documentName) {
            return res.status(400).json({ 
              error: 'Missing required fields', 
              details: 'documentType and documentName are required' 
            });
          }
          
          // Handle null userId
          const finalUserId = userId && userId !== 'null' ? userId : 'anonymous_' + Date.now();
          console.log('Final user ID:', finalUserId);
  
      // Validate documentType
      const validTypes = ['agenda', 'minutes', 'tab', 'both', 'name'];
      if (!validTypes.includes(documentType.toLowerCase())) {
        return res.status(400).json({ 
          error: 'Invalid document type', 
          details: 'documentType must be "agenda", "minutes", "tab", "both", or "name"' 
        });
      }
  
      console.log(`📊 BACKEND RECEIVED: documentType='${documentType}', documentName='${documentName}', meetingName='${meetingName || 'Unknown Meeting'}'`);
  
      // Log the click data for debugging
      const clickLog = {
        timestamp: new Date().toISOString(),
        documentType,
        documentName,
        meetingName: meetingName || 'Unknown Meeting',
        userId: userId || 'Anonymous',
        ip: req.ip || req.connection.remoteAddress || 'Unknown',
        userAgent: req.get('User-Agent') || 'Unknown'
      };
      console.log('📊 CLICK DATA:', JSON.stringify(clickLog, null, 2));
  
      // Check if user already has a record (any document type for today)
      let existingRecord = null;
      try {
        const today = new Date().toISOString().split('T')[0];
        console.log(`Looking for existing record for user: ${finalUserId} on ${today}`);
        
        // Get all records and filter manually to debug
        const allRecords = await base("Click Tracking").select().all();
        console.log(`Total records in table: ${allRecords.length}`);
        
        // Find any existing record for this user today (regardless of document type)
        existingRecord = allRecords.find(record => {
          const recordUserId = record.fields["User ID"];
          const recordDate = record.fields["Click Date"];
          
          console.log(`Checking record: User=${recordUserId}, Date=${recordDate}`);
          
          return recordUserId === finalUserId && recordDate === today;
        });
        
        if (existingRecord) {
          console.log(`✅ Found existing record for user ${finalUserId} on ${today}`);
          console.log(`Current Minutes: ${existingRecord.fields["Minutes"] || 0}`);
          console.log(`Current Agenda: ${existingRecord.fields["Agenda"] || 0}`);
        } else {
          console.log(`❌ No existing record found for user ${finalUserId} on ${today}`);
        }
      } catch (error) {
        console.log('Error checking existing records:', error.message);
      }
  
      // Create or update click tracking record
      let clickData;
      if (existingRecord) {
        // Update existing record - increment the specific column
        const currentMinutes = existingRecord.fields["Minutes"] || 0;
        const currentAgenda = existingRecord.fields["Agenda"] || 0;
        
        let updateFields = {
          "Click Date": new Date().toISOString().split('T')[0]
        };
        
        console.log(`🔍 PROCESSING UPDATE: documentType='${documentType}' (lowercase: '${documentType.toLowerCase()}')`);
        
        if (documentType.toLowerCase() === 'minutes') {
          updateFields["Minutes"] = currentMinutes + 1;
          console.log(`✅ MINUTES UPDATE: ${currentMinutes} → ${currentMinutes + 1}`);
        } else if (documentType.toLowerCase() === 'agenda') {
          updateFields["Agenda"] = currentAgenda + 1;
          console.log(`✅ AGENDA UPDATE: ${currentAgenda} → ${currentAgenda + 1}`);
        } else if (documentType.toLowerCase() === 'tab') {
          // For tab clicks, only increment Numbers
          const currentNumbers = existingRecord.fields["Tab"] || 0;
          updateFields["Tab"] = currentNumbers + 1;
          console.log(`✅ TAB/NUMBERS UPDATE: ${currentNumbers} → ${currentNumbers + 1}`);
        } else if (documentType.toLowerCase() === 'both') {
          // For min-agenda clicks, increment Agenda-Minutes field
          const currentAgendaMinutes = existingRecord.fields["Agenda-Minutes"] || 0;
          updateFields["Agenda-Minutes"] = currentAgendaMinutes + 1;
          console.log(`✅ AGENDA-MINUTES UPDATE: ${currentAgendaMinutes} → ${currentAgendaMinutes + 1}`);
        } else if (documentType.toLowerCase() === 'name') {
          // For getname clicks, update Meeting Name
          updateFields["Meeting Name"] = documentName;
          console.log(`✅ NAME UPDATE: Meeting Name set to '${documentName}'`);
        } else {
          console.log(`❌ UNKNOWN DOCUMENT TYPE: '${documentType}' - No update performed`);
        }
        
        clickData = {
          id: existingRecord.id,
          fields: updateFields
        };
      } else {
        // Create new record with initial counts
        let initialFields = {
          "Document Name": documentName,
          "Meeting Name": meetingName || "Unknown Meeting",
          "User ID": finalUserId,
          "Email": userEmail || "",
          "Click Date": new Date().toISOString().split('T')[0],
          "Minutes": 0,
          "Agenda": 0,
          "Tab": 0,
          "Agenda-Minutes": 0
        };
        
        console.log(`🔍 PROCESSING NEW RECORD: documentType='${documentType}' (lowercase: '${documentType.toLowerCase()}')`);
        
        if (documentType.toLowerCase() === 'minutes') {
          initialFields["Minutes"] = 1;
          console.log(`✅ CREATING NEW RECORD: Minutes = 1`);
        } else if (documentType.toLowerCase() === 'agenda') {
          initialFields["Agenda"] = 1;
          console.log(`✅ CREATING NEW RECORD: Agenda = 1`);
        } else if (documentType.toLowerCase() === 'tab') {
          initialFields["Tab"] = 1;
          console.log(`✅ CREATING NEW RECORD: Numbers = 1`);
        } else if (documentType.toLowerCase() === 'both') {
          // For min-agenda clicks, set Agenda-Minutes to 1
          initialFields["Agenda-Minutes"] = 1;
          console.log(`✅ CREATING NEW RECORD: Agenda-Minutes = 1`);
        } else if (documentType.toLowerCase() === 'name') {
          // For getname clicks, set Meeting Name
          initialFields["Meeting Name"] = documentName;
          console.log(`✅ CREATING NEW RECORD: Meeting Name set to '${documentName}'`);
        } else {
          console.log(`❌ UNKNOWN DOCUMENT TYPE FOR NEW RECORD: '${documentType}' - No specific field set`);
        }
        
        clickData = {
          fields: initialFields
        };
      }
  
      // Store in Airtable - try multiple table options
      let saved = false;
      
      // Try "Click Tracking" table first
      try {
        console.log("Attempting to save to Click Tracking table...");
        console.log("Click data:", JSON.stringify(clickData, null, 2));
        
        if (existingRecord) {
          // Update existing record
          await base("Click Tracking").update([clickData]);
          console.log(`Click count updated for user ${userId}: ${clickData.fields["Tab"]} clicks`);
        } else {
          // Create new record
          await base("Click Tracking").create([clickData]);
          console.log(`New click record created for user ${userId}`);
        }
        
        console.log(`Click tracked successfully in Click Tracking table: ${documentType} - ${documentName}`);
        saved = true;
      } catch (airtableError) {
        console.log("Click Tracking table error:", airtableError.message);
        console.log("Error details:", JSON.stringify(airtableError, null, 2));
        console.log("Trying alternatives...");
        
        // Try storing in existing table as fallback with basic fields only
        try {
          // Use basic fields that should exist in most tables
          const fallbackData = {
            fields: {
              "First Name": `Click: ${documentType}`,
              "Last Name": documentName,
              "Email": `tracking-${Date.now()}@biaw.com`,
              "Company": meetingName || "Unknown Meeting"
            }
          };
          
          // Try to store in your existing table
          await base(process.env.AIRTABLE_TABLE_NAME4).create([fallbackData]);
          console.log(`Click tracked successfully in fallback table: ${documentType} - ${documentName}`);
          saved = true;
        } catch (fallbackError) {
          console.error("Error storing click in fallback table:", fallbackError);
          
          // If fallback also fails, just log the data
          console.log("📊 CLICK TRACKING DATA (not saved to Airtable):");
          console.log(`- Document Type: ${documentType}`);
          console.log(`- Document Name: ${documentName}`);
          console.log(`- Meeting Name: ${meetingName || 'Unknown Meeting'}`);
          console.log(`- User ID: ${userId || 'Anonymous'}`);
          console.log(`- Timestamp: ${new Date().toISOString()}`);
          console.log(`- IP: ${req.ip || req.connection.remoteAddress || 'Unknown'}`);
        }
      }
      
      if (!saved) {
        console.log("⚠️ Could not save to Airtable - data tracked in logs only");
      }
  
      res.status(200).json({ 
        message: 'Click tracked successfully',
        documentType,
        documentName,
        timestamp: new Date().toISOString()
      });
  
    } catch (error) {
      console.error("Error tracking click:", error);
      res.status(500).json({ 
        error: 'Failed to track click', 
        details: error.message 
      });
    }
  };
  
  // GET /analytics/clicks - Get click analytics
  exports.getClickAnalytics = async (req, res) => {
    try {
      const { startDate, endDate, documentType } = req.query;
      
      // Build filter formula for Airtable query
      let filterFormula = "";
      const conditions = [];
      
      if (startDate) {
        conditions.push(`IS_SAME({Click Date}, "${startDate}", "day")`);
      }
      if (endDate) {
        conditions.push(`IS_SAME({Click Date}, "${endDate}", "day")`);
      }
      if (documentType) {
        conditions.push(`{Document Type} = "${documentType}"`);
      }
      
      if (conditions.length > 0) {
        filterFormula = `AND(${conditions.join(", ")})`;
      }
  
      console.log("Fetching click analytics with filter:", filterFormula);
  
      // Get click data from Airtable
      const records = await base("Click Tracking")
        .select({ 
          filterByFormula: filterFormula || undefined,
          sort: [{ field: "Click Date", direction: "desc" }]
        })
        .all();
  
      // Process analytics data
      const analytics = {
        totalClicks: records.length,
        byDocumentType: {},
        byMeeting: {},
        byDate: {},
        recentClicks: []
      };
  
      records.forEach(record => {
        const fields = record.fields;
        const docType = fields["Document Type"];
        const meeting = fields["Meeting Name"];
        const clickDate = fields["Click Date"];
        
        // Count by document type
        analytics.byDocumentType[docType] = (analytics.byDocumentType[docType] || 0) + 1;
        
        // Count by meeting
        analytics.byMeeting[meeting] = (analytics.byMeeting[meeting] || 0) + 1;
        
        // Count by date
        const dateKey = clickDate ? clickDate.split('T')[0] : 'Unknown';
        analytics.byDate[dateKey] = (analytics.byDate[dateKey] || 0) + 1;
        
        // Add to recent clicks (last 10)
        if (analytics.recentClicks.length < 10) {
          analytics.recentClicks.push({
            documentType: docType,
            documentName: fields["Document Name"],
            meetingName: meeting,
            clickDate: clickDate,
            userId: fields["User ID"]
          });
        }
      });
  
      res.status(200).json({
        message: 'Analytics retrieved successfully',
        analytics,
        query: {
          startDate,
          endDate,
          documentType
        }
      });
  
    } catch (error) {
      console.error("Error getting click analytics:", error);
      res.status(500).json({ 
        error: 'Failed to get analytics', 
        details: error.message 
      });
    }
  }; 