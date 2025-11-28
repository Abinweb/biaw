// Click Tracking Script for Minutes and Agendas
// Add this script to your website to track clicks on minutes and agendas

class ClickTracker {
  constructor(apiBaseUrl) {
    this.apiBaseUrl = apiBaseUrl || 'https://biaw-member-test.onrender.com';
  }

  // Track a click on a document
  async trackClick(documentType, documentName, meetingName = null, userId = null) {
    try {
      const response = await fetch(`${this.apiBaseUrl}/track-click`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          documentType,
          documentName,
          meetingName,
          userId
        })
      });

      if (response.ok) {
        console.log('Click tracked successfully');
        return await response.json();
      } else {
        console.error('Failed to track click:', response.statusText);
      }
    } catch (error) {
      console.error('Error tracking click:', error);
    }
  }

  // Get analytics data
  async getAnalytics(startDate = null, endDate = null, documentType = null) {
    try {
      const params = new URLSearchParams();
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      if (documentType) params.append('documentType', documentType);

      const response = await fetch(`${this.apiBaseUrl}/analytics/clicks?${params}`);
      
      if (response.ok) {
        return await response.json();
      } else {
        console.error('Failed to get analytics:', response.statusText);
      }
    } catch (error) {
      console.error('Error getting analytics:', error);
    }
  }
}

// Initialize the tracker
const clickTracker = new ClickTracker();

// Auto-track clicks on agenda and minutes links
document.addEventListener('DOMContentLoaded', function() {
  // Find all agenda and minutes links
  const agendaLinks = document.querySelectorAll('a[href*="agenda"], a[href*="Agenda"]');
  const minutesLinks = document.querySelectorAll('a[href*="minutes"], a[href*="Minutes"]');
  
  // Track agenda clicks
  agendaLinks.forEach(link => {
    link.addEventListener('click', function(e) {
      const documentName = this.textContent.trim() || this.href;
      const meetingName = getMeetingName(this);
      
      clickTracker.trackClick('agenda', documentName, meetingName);
    });
  });
  
  // Track minutes clicks
  minutesLinks.forEach(link => {
    link.addEventListener('click', function(e) {
      const documentName = this.textContent.trim() || this.href;
      const meetingName = getMeetingName(this);
      
      clickTracker.trackClick('minutes', documentName, meetingName);
    });
  });
});

// Helper function to extract meeting name from context
function getMeetingName(element) {
  // Try to find meeting name from parent elements
  let parent = element.parentElement;
  while (parent && parent !== document.body) {
    // Look for meeting name in parent text or data attributes
    const meetingText = parent.textContent;
    if (meetingText && meetingText.length < 100) {
      return meetingText.trim();
    }
    parent = parent.parentElement;
  }
  return 'Unknown Meeting';
}

// Manual tracking function (call this when you know the details)
function trackDocumentClick(documentType, documentName, meetingName = null) {
  clickTracker.trackClick(documentType, documentName, meetingName);
}

// Example usage for specific links:
// <a href="/agenda.pdf" onclick="trackDocumentClick('agenda', 'Fall Board Meeting Agenda', 'Fall Board Meeting')">Agenda →</a>
// <a href="/minutes.pdf" onclick="trackDocumentClick('minutes', 'Fall Board Meeting Minutes', 'Fall Board Meeting')">Minutes →</a>
