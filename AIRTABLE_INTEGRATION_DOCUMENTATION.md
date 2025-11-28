# Airtable Integration Documentation

## 📋 **Overview**

This document provides comprehensive documentation for all Airtable integrations and functions used in the Class Registration System. The system uses Airtable as the primary database with multiple tables for managing classes, payments, members, waitlists, and certifications.

## 🏗️ **Architecture**

### **Configuration Setup**
```javascript
// config/database.js
const Airtable = require('airtable');

// Configure Airtable
Airtable.configure({
  apiKey: process.env.AIRTABLE_API_KEY,
});

const base = Airtable.base(process.env.AIRTABLE_BASE_ID);

// Multiple bases support
const base2 = new Airtable({ apiKey: process.env.AIRTABLE_API_KEY2 }).base(process.env.AIRTABLE_BASE_ID2);
const base3 = new Airtable({ apiKey: process.env.AIRTABLE_API_KEY3 }).base(process.env.AIRTABLE_BASE_ID3);
```

### **Table Structure**
```javascript
const TABLES = {
  BIAW_CLASSES: 'Biaw Classes',
  PAYMENT_RECORDS: 'Payment Records',
  MULTIPLE_CLASS_REGISTRATION: 'Multiple Class Registration',
  MEMBERS: 'Members',
  JOINT_WAITLIST: 'Joint waitlist',
  CATEGORY: 'Category',
  SPECIAL_CLASSES: 'Special Classes',
  CESCL_CLASS_REGISTERED_RECORDS: 'CESCL class registered records',
  CARDS: 'Cards'
};
```

## 📊 **Table Descriptions & Functions**

### **1. Biaw Classes Table**

**Purpose**: Main table for storing class information and managing class lifecycle.

#### **Key Fields**:
- `Name`: Class name
- `Field ID`: Unique identifier for the class
- `Price - Member`: Member pricing
- `Price - Non Member`: Non-member pricing
- `Number of seats`: Total available seats
- `Number of seats remaining`: Available seats
- `Product Type`: "In person" or "Online"
- `Publish / Unpublish`: Publishing status
- `Member Price ID`: Stripe member price ID
- `Non-Member Price ID`: Stripe non-member price ID
- `Coupon Code`: Discount coupon code
- `slug`: Webflow URL slug

#### **Class Model Functions**:

```javascript
// models/Class.js

// Update class record with Stripe and Webflow information
static async updateClassRecord(recordId, stripeInfo, generatedCode2, itemIds, classDetails, nonMemberUrl = null)

// Get class by field ID
static async getClassByFieldId(fieldId)

// Get class by Airtable record ID
static async getClassById(recordId)

// Update class seats
static async updateClassSeats(classId, seatsRemaining, totalPurchasedSeats)

// Get all classes for seat synchronization
static async getAllClasses()

// Get classes for seat update
static async getClassesForSeatUpdate()

// Get classes for coupon creation
static async getClassesForCouponCreation()

// Update class seats for refund
static async updateClassSeatsForRefund(memberId, seatsPurchased)

// Update class seats for booking
static async updateClassSeatsForBooking(classId, seatsPurchased)

// Update class with coupon
static async updateClassWithCoupon(recordId, generatedCode)

// Update admin class seats
static async updateAdminClassSeats(recordId, newRemainingSeats, newTotalSeats)

// Update related class items
static async updateRelatedClassItems(recordId, newRemainingSeats, newTotalSeats)
```

#### **Usage Examples**:

```javascript
// Get class by Field ID
const classRecord = await Class.getClassByFieldId('rec123456789');

// Update class seats after booking
await Class.updateClassSeatsForBooking(classId, 2);

// Update class with Stripe information
await Class.updateClassRecord(recordId, stripeInfo, couponCode, itemIds, classDetails);
```

### **2. Payment Records Table**

**Purpose**: Track payment transactions and registration status.

#### **Key Fields**:
- `Name`: Customer name
- `Email`: Customer email
- `Member`: Link to Members table
- `Airtable id`: Class reference
- `Payment Status`: "Pending", "Paid", "Refunded", "ROII-Free"
- `Biaw Classes`: Link to class
- `Multiple Class Registration`: Link to seat records
- `Number of seat Purchased`: Number of seats
- `Booking Type`: "User booked" or "Admin booked"
- `ROII member`: "Yes" or "No"
- `Payment Intent`: Stripe payment intent ID
- `Amount Total`: Total payment amount

#### **Payment Model Functions**:

```javascript
// models/Payment.js

// Get payment record by ID
static async getPaymentRecordById(recordId)

// Update payment record
static async updatePaymentRecord(recordId, updateData)

// Create payment record
static async createPaymentRecord(paymentData)

// Update multiple class registration records
static async updateMultipleClassRegistrations(registrationIds, updateData)

// Get payment records for sync
static async getPaymentRecordsForSync()

// Update payment status
static async updatePaymentStatus(recordId, status, additionalFields = {})

// Update payment for refund
static async updatePaymentForRefund(recordId, seatsPurchased)

// Update payment for ROII cancellation
static async updatePaymentForROIICancellation(recordId, seatsPurchased)

// Update payment for cancellation without refund
static async updatePaymentForCancellationWithoutRefund(recordId, seatsPurchased)

// Update multiple class registration status
static async updateMultipleClassRegistrationStatus(registrationId, status)

// Get paid admin bookings
static async getPaidAdminBookings()

// Get ROII-free admin bookings
static async getROIIFreeAdminBookings()

// Reject admin booking
static async rejectAdminBooking(recordId)

// Complete admin booking
static async completeAdminBooking(recordId)

// Complete ROII-free admin booking
static async completeROIIFreeAdminBooking(recordId)
```

#### **Usage Examples**:

```javascript
// Create payment record
const paymentRecord = {
  "Name": "John Doe",
  "Email": "john@example.com",
  "Member": [memberId],
  "Airtable id": classId,
  "Payment Status": "Pending",
  "Number of seat Purchased": "2"
};
const createdRecord = await Payment.createPaymentRecord(paymentRecord);

// Update payment status
await Payment.updatePaymentStatus(recordId, "Paid", {
  "Payment Intent": paymentIntentId,
  "Amount Total": "$200.00"
});
```

### **3. Multiple Class Registration Table**

**Purpose**: Individual seat records for each participant.

#### **Key Fields**:
- `Name`: Participant name
- `Email`: Participant email
- `Phone Number`: Participant phone
- `Time Stamp`: Registration timestamp
- `Purchased class Airtable ID`: Class reference
- `Payment Status`: "Pending", "Paid", "Refunded"
- `Biaw Classes`: Link to class
- `Address`: Participant address (for CESCL classes)
- `Company Name`: Company information
- `Old CESCL certificate number`: Previous certification

#### **Usage in Controllers**:

```javascript
// controllers/classController.js

// Create seat records for each participant
for (let i = 1; i <= 10; i++) {
  const name = fields[`P${i}-Name`];
  const email = fields[`P${i}-Email`];
  const phone = fields[`P${i}-Phone-number`];

  if (!name && !email && !phone) continue;

  const seatRecord = {
    Name: name || "",
    Email: email || "",
    "Phone Number": phone || "",
    "Time Stamp": timestampField,
    "Purchased class Airtable ID": airID,
    "Payment Status": "Pending",
    "Biaw Classes": [biawClassId],
    "Address": address,
    "Company Name": companyName,
    "Old CESCL certificate number": oldCertificateNumber,
  };

  const createdSeatRecord = await base(TABLES.MULTIPLE_CLASS_REGISTRATION).create(seatRecord);
  seatRecordIds.push(createdSeatRecord.id);
}
```

### **4. Members Table**

**Purpose**: Validate member IDs and store member information.

#### **Key Fields**:
- `Member ID`: Unique member identifier
- `Name`: Member name
- `Email`: Member email
- `Status`: Member status

#### **Member Model Functions**:

```javascript
// models/Member.js

// Validate member ID
static async validateMemberId(memberId)

// Get member by ID
static async getMemberById(memberId)
```

#### **Usage Examples**:

```javascript
// Validate member ID before registration
const validMemberId = await Member.validateMemberId(userId);

// Get member details
const memberRecord = await Member.getMemberById(memberId);
```

### **5. Joint Waitlist Table**

**Purpose**: Manage waitlist entries and notifications.

#### **Key Fields**:
- `Name`: Waitlist participant name
- `Email`: Waitlist participant email
- `Phone Number`: Contact phone
- `Class Name`: Class they're waitlisted for
- `Notified`: "Yet to Notify" or "Notified"
- `Time Stamp`: Waitlist entry timestamp

#### **Waitlist Model Functions**:

```javascript
// models/Waitlist.js

// Get waitlist records that need notification
static async getWaitlistRecordsForNotification()

// Mark waitlist record as notified
static async markAsNotified(recordId)

// Create waitlist entry
static async createWaitlistEntry(waitlistData)
```

#### **Usage Examples**:

```javascript
// Create waitlist entry
const waitlistData = {
  "Name": "Jane Doe",
  "Email": "jane@example.com",
  "Phone Number": "555-1234",
  "Class Name": "Online CESCL Certification",
  "Notified": "Yet to Notify",
  "Time Stamp": timestampField
};
const waitlistRecord = await Waitlist.createWaitlistEntry(waitlistData);

// Get records needing notification
const pendingNotifications = await Waitlist.getWaitlistRecordsForNotification();
```

### **6. Category Table**

**Purpose**: Manage class categories and their relationships.

#### **Key Fields**:
- `Category Name`: Category name
- `Category Description`: Category description
- `Item Id (from Biaw Classes)`: Member class items
- `Item Id 2 (from Biaw Classes)`: Non-member class items
- `Member item Webflow ID`: Webflow member category ID
- `Non-Member item Webflow ID`: Webflow non-member category ID
- `Listing Order`: Sort order
- `status`: Publishing status

## 🔄 **Airtable Service Functions**

### **AirtableService (services/airtableService.js)**

```javascript
// Update certificate card attachment
async function updateCertificateCardAttachment(recordId, fileUrl)

// Update certificate attachment
async function updateCertificateAttachment(recordId, fileUrl)

// Update status to certificate created
async function updateStatusToCertificateCreated(recordId)

// Create CESCL certified member
async function createCESCLCertifiedMember(memberData)

// Update email status to mailed
async function updateEmailStatusToMailed(recordId)

// Upload PDF directly to Airtable
async function uploadPdfDirectToAirtable(recordId, pdfBuffer)
```

### **Purchase Record Sync Service (services/purchaseRecordSyncService.js)**

```javascript
// Push purchase record to Webflow CMS
static async pushPurchaseRecordToWebflow(record, classDetails)
```

**Features**:
- Creates or updates purchase records in Webflow CMS
- Handles both member and non-member variants
- Manages payment status synchronization
- Updates cancellation status
- Publishes changes to live environment

### **Category Sync Service (services/categorySyncService.js)**

```javascript
// Sync categories from Airtable to Webflow
static async syncCategories(webhookData = null)
```

**Features**:
- Creates member and non-member category variants
- Validates related class IDs
- Updates existing categories
- Manages Webflow staging → live workflow
- Updates Airtable with Webflow IDs

## 🔗 **Webhook Integration**

### **Airtable Webhook Controllers**

```javascript
// controllers/airtableWebhookController.js

// Handle class updates
static async handleUpdateWebhook(req, res)

// Handle class deletions
static async handleDeleteWebhook(req, res)

// Handle special class operations
static async handleSpecialWebhook(req, res)

// Handle category synchronization
static async handleCategorySyncWebhook(req, res)
```

### **Webhook Processing Flow**

1. **Class Publishing**:
   - Airtable webhook triggers when status changes to "Publish"
   - Creates Stripe products and prices
   - Publishes to Webflow CMS
   - Updates Airtable with Stripe and Webflow IDs

2. **Seat Updates**:
   - Real-time synchronization of seat counts
   - Updates both Airtable and Webflow
   - Triggers waitlist notifications

3. **Category Sync**:
   - Automatic category synchronization
   - Creates member/non-member variants
   - Manages related class relationships

## 📊 **Query Patterns & Filtering**

### **Common Filter Formulas**

```javascript
// Get class by Field ID
filterByFormula: `{Field ID} = '${fieldId}'`

// Get member by Member ID
filterByFormula: `{Member ID} = '${memberId}'`

// Get waitlist records needing notification
filterByFormula: `{Notified} = "Yet to Notify"`

// Get classes for seat updates
filterByFormula: 'OR({Seat addition status} = "Updated", {Seat reduction status } = "Updated")'

// Get classes for coupon creation
filterByFormula: `AND({% Discounts} > 0, {Coupon Code} = "", {Member Price ID} != "", {Non-Member Price ID} != "", {Publish / Unpublish} = "Update")`

// Get paid admin bookings
filterByFormula: `AND(
  {Booking Type} = "Admin booked",
  {Payment Status} = "Paid",
  {Member ID (from User ID)} != "",
  {Biaw Classes} != "",
  {Email} != "",
  NOT({Field ID (from Biaw Classes)} = ""),
  OR(
    {Admin class booking status} = "",
    {Admin class booking status} = "Rejected"
  )
)`
```

### **Record Operations**

```javascript
// Create record
const record = await base(TABLES.BIAW_CLASSES).create(data);

// Update record
await base(TABLES.BIAW_CLASSES).update(recordId, updateData);

// Find record by ID
const record = await base(TABLES.BIAW_CLASSES).find(recordId);

// Select records with filter
const records = await base(TABLES.BIAW_CLASSES)
  .select({
    filterByFormula: `{Field ID} = '${fieldId}'`,
    maxRecords: 1,
  })
  .firstPage();

// Get all records
const records = await base(TABLES.BIAW_CLASSES).select().all();
```

## 🔧 **Error Handling & Logging**

### **Error Handling Patterns**

```javascript
// Standard error handling pattern
try {
  const records = await base(TABLES.BIAW_CLASSES)
    .select({
      filterByFormula: `{Field ID} = '${fieldId}'`,
      maxRecords: 1,
    })
    .firstPage();

  if (records.length === 0) {
    throw new Error(`No matching class found for Field ID: ${fieldId}`);
  }

  return records[0];
} catch (error) {
  logError("Getting class by field ID", error);
  throw error;
}
```

### **Logging Functions**

```javascript
// utils/helpers.js
const logError = (operation, error) => {
  console.error(`Error in ${operation}:`, {
    message: error.message,
    stack: error.stack,
    timestamp: new Date().toISOString()
  });
};
```

## 📈 **Performance Considerations**

### **Optimization Strategies**

1. **Selective Field Loading**:
   ```javascript
   // Only load required fields
   const records = await base(TABLES.BIAW_CLASSES)
     .select({
       fields: ['Name', 'Field ID', 'Price - Member'],
       filterByFormula: `{Status} = "Active"`
     })
     .all();
   ```

2. **Batch Operations**:
   ```javascript
   // Update multiple records efficiently
   for (const registrationId of registrationIds) {
     await base(TABLES.MULTIPLE_CLASS_REGISTRATION).update(registrationId, updateData);
   }
   ```

3. **Caching**:
   ```javascript
   // Cache frequently accessed data
   const classCache = new Map();
   const getClassById = async (id) => {
     if (classCache.has(id)) {
       return classCache.get(id);
     }
     const record = await base(TABLES.BIAW_CLASSES).find(id);
     classCache.set(id, record);
     return record;
   };
   ```

## 🔐 **Security & Validation**

### **Input Validation**

```javascript
// Validate required fields
if (!classDetails.Name || !classDetails["Price - Member"]) {
  throw new Error("Class details are incomplete");
}

// Validate member ID
if (!memberId) {
  throw new Error("Member ID is required.");
}

// Sanitize input
const sanitizedFieldId = fieldId.replace(/[^a-zA-Z0-9-_]/g, '');
```

### **Record Validation**

```javascript
// Check if record exists
if (records.length === 0) {
  throw new Error(`No matching record found for ID: ${recordId}`);
}

// Validate record structure
if (!record.fields || !record.fields.Name) {
  throw new Error("Invalid record structure");
}
```

## 📋 **Environment Variables**

### **Required Environment Variables**

```env
# Primary Airtable
AIRTABLE_API_KEY=your_airtable_api_key
AIRTABLE_BASE_ID=your_airtable_base_id
AIRTABLE_TABLE_NAME=your_table_name

# Additional Airtable bases
AIRTABLE_API_KEY2=your_second_api_key
AIRTABLE_BASE_ID2=your_second_base_id
AIRTABLE_TABLE_NAME2=your_second_table_name

AIRTABLE_API_KEY3=your_third_api_key
AIRTABLE_BASE_ID3=your_third_base_id
AIRTABLE_TABLE_NAME3=your_third_table_name

# Table names
AIRTABLE_TABLE_NAME4=your_fourth_table_name
AIRTABLE_TABLE_NAME5=your_fifth_table_name
```

## 🧪 **Testing & Debugging**

### **Testing Patterns**

```javascript
// Test class retrieval
const testClassRetrieval = async () => {
  try {
    const classRecord = await Class.getClassByFieldId('test-field-id');
    console.log('Class retrieved:', classRecord);
  } catch (error) {
    console.error('Test failed:', error.message);
  }
};

// Test payment creation
const testPaymentCreation = async () => {
  try {
    const paymentData = {
      "Name": "Test User",
      "Email": "test@example.com",
      "Payment Status": "Pending"
    };
    const record = await Payment.createPaymentRecord(paymentData);
    console.log('Payment created:', record);
  } catch (error) {
    console.error('Test failed:', error.message);
  }
};
```

### **Debugging Tools**

```javascript
// Enable detailed logging
const DEBUG_MODE = process.env.NODE_ENV === 'development';

const debugLog = (operation, data) => {
  if (DEBUG_MODE) {
    console.log(`[DEBUG] ${operation}:`, JSON.stringify(data, null, 2));
  }
};

// Monitor Airtable API calls
const monitorAirtableCall = async (operation, callback) => {
  const startTime = Date.now();
  try {
    const result = await callback();
    const duration = Date.now() - startTime;
    console.log(`[AIRTABLE] ${operation} completed in ${duration}ms`);
    return result;
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[AIRTABLE] ${operation} failed after ${duration}ms:`, error.message);
    throw error;
  }
};
```

## 📚 **Best Practices**

### **Code Organization**

1. **Model Layer**: Handle all Airtable operations
2. **Service Layer**: Business logic and external integrations
3. **Controller Layer**: HTTP request handling
4. **Configuration**: Centralized Airtable configuration

### **Error Handling**

1. **Always validate inputs** before Airtable operations
2. **Use try-catch blocks** for all Airtable calls
3. **Log errors** with context information
4. **Provide meaningful error messages** to users

### **Performance**

1. **Use filters** to limit data retrieval
2. **Batch operations** when possible
3. **Cache frequently accessed data**
4. **Monitor API usage** and rate limits

### **Security**

1. **Validate all inputs** before database operations
2. **Use environment variables** for sensitive data
3. **Sanitize field names** and values
4. **Implement proper access controls**

This documentation provides a comprehensive guide to all Airtable integrations and functions used in the Class Registration System, enabling developers to understand, maintain, and extend the system effectively.
