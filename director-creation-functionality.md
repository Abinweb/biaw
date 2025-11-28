# Director Creation Functionality Overview

## 🎯 **Purpose**
The director creation system manages Board of Directors access through Airtable webhooks, creating/updating Memberstack accounts and sending appropriate notifications.

## 📋 **Webhook Endpoint**
- **Route**: `POST /api/directors`
- **Trigger**: Airtable webhook when Director Access table is updated
- **Required Field**: `Create Account` must be set to "Create/update"

## 🔍 **Input Validation**

### Required Fields
- `Email` - Director's email address
- `First Name` - Director's first name
- `Last Name` - Director's last name
- `Company Name` - Director's company
- `Password` - Must be at least 8 characters

### Optional Fields
- `Company ID` - For member verification
- `User` - Member type (if provided, Company ID must also be provided)
- `Director` - Boolean flag for director status
- `Create Account` - Must be "Create/update" to process

### Validation Rules
1. **Required Fields Check**: All mandatory fields must be present
2. **Company ID & User Consistency**: If Company ID is provided, User must also be provided (and vice versa)
3. **Password Strength**: Minimum 8 characters
4. **Company ID Validation**: If both Company ID and User are provided, they must be a valid combination

## 🔄 **Processing Flow**

### Step 1: Check Existing Member
```javascript
let memberId = await checkMemberstackEmail(email);
```

### Step 2: Build Custom Fields
```javascript
const customFields = {
  "first-name": firstName,
  "last-name": lastName,
  "company": companyName,
  director: Director ? "Director" : "Non-Director",
  // Conditional fields based on webhook data
};
```

### Step 3: Handle Existing vs New Members

#### **Existing Member (Update)**
1. **Fetch Current User Type**: Get existing user type from Memberstack
2. **Update Member Data**: Update custom fields and profile
3. **Plan Management**: 
   - If upgrading from Non-Member to Member: Add member plan, remove non-member plan
   - If User field is empty: Preserve existing user type and plans
4. **Update Airtable**: Update "Biaw.com Accounts" table with new data

#### **New Member (Create)**
1. **Create Memberstack Account**: Create new member with provided data
2. **Update Airtable**: Link Member ID to Director Access record
3. **Send Welcome Email**: Notify director of account creation

### Step 4: Director Email Notifications

#### **Director Access Granted** (Director = true)
```
Subject: "BIAW Board of Directors Access"
Content: Welcome message with access details and contact information
```

#### **Director Access Removed** (Director = false)
```
Subject: "Notice of Removal from BIAW Board of Directors Access"
Content: Removal notice with appreciation for service
```

### Step 5: Update Director Access Record
```javascript
await base("Director Access").update(id, {
  "Member ID": finalMemberId,
  "Create Account": "Created/Updated"
});
```

## 🏗️ **Memberstack Integration**

### Custom Fields
- `first-name`: Director's first name
- `last-name`: Director's last name
- `company`: Company name
- `director`: "Director" or "Non-Director"
- `companyid`: Company ID (if provided)
- `user-type`: "Member" or "Non-Member" (if User field provided)
- `mbr-type`: Member type (if User field provided)

### Plan Assignment
- **Member Plan**: `pln_member-6rbu0fhl` (if User field indicates member)
- **Non-Member Plan**: `pln_non-member-1ibv0fnj` (if User field indicates non-member)

## 📊 **Airtable Tables Updated**

### 1. Director Access Table
- Updates the webhook record with Member ID
- Sets "Create Account" to "Created/Updated"

### 2. Biaw.com Accounts Table
- Updates member record with:
  - Company ID Used
  - User type
  - Membership Status

## 📧 **Email Notifications**

### New Account Creation
- **Recipient**: Director's email
- **Subject**: "Account Created - Action Required to Set Password"
- **Content**: Instructions to complete registration

### Director Access Changes
- **Recipient**: Director's email
- **Subject**: Varies based on Director status
- **Content**: Access granted/removed notification

## ⚠️ **Error Handling**

### Validation Errors
- Missing required fields
- Invalid password length
- Company ID/User mismatch
- Invalid Company ID/Member Type combination

### Processing Errors
- Memberstack API failures
- Airtable update failures
- Email sending failures (non-critical)

## 🔧 **Key Features**

### 1. **Flexible Member Management**
- Handles both new member creation and existing member updates
- Preserves existing data when updating
- Supports member type upgrades

### 2. **Director Status Management**
- Automatically sets director status in Memberstack
- Sends appropriate notifications based on director status
- Tracks director access changes

### 3. **Plan Management**
- Automatically assigns correct plans based on member type
- Handles plan upgrades from non-member to member
- Preserves existing plans when appropriate

### 4. **Comprehensive Logging**
- Detailed console logging for debugging
- Error tracking and reporting
- Process step tracking

## 🚀 **Usage Example**

### Airtable Webhook Payload
```json
{
  "id": "rec123456789",
  "fields": {
    "Email": "director@company.com",
    "First Name": "John",
    "Last Name": "Doe",
    "Company Name": "ABC Construction",
    "Company ID": "COMP123",
    "Password": "securepassword123",
    "User": "Member",
    "Create Account": "Create/update",
    "Director": true
  }
}
```

### Expected Outcome
1. Memberstack account created/updated
2. Director status set to "Director"
3. Member plan assigned
4. Airtable records updated
5. Welcome/access notification sent
6. Director Access record marked as "Created/Updated"

## 📝 **Notes**
- The system is designed to be idempotent (safe to run multiple times)
- Email failures don't block the main process
- All operations include proper error handling and logging
- The system supports both member and non-member directors

