# Tax Calculation System for Class Purchases

## Overview

This system implements intelligent tax calculation for class purchases based on class type (Online vs Offline). The system automatically determines the appropriate address for tax calculation and handles user input requirements accordingly.

## Class Types

### Online Classes
- **Tax Address**: User's address (required)
- **Behavior**: Users must provide their address for tax calculation
- **Identification**: Classes with "Product Type" = "Online"
- **Tax Code**: `txcd_20060045`

### Offline Classes (In-Person)
- **Tax Address**: Class location (pre-filled)
- **Behavior**: Uses the class location for tax calculation, no user input required
- **Identification**: Classes with "Product Type" = "In person"
- **Tax Code**: `txcd_20060044`

## API Endpoints

### 1. Get Class Tax Details
```
GET /class-tax-details/:airID
```

**Purpose**: Get class details to determine tax requirements on frontend

**Response**:
```json
{
  "message": "Class details retrieved successfully",
  "classType": "online|offline",
  "requiresAddress": true|false,
  "classLocation": {
    "line1": "123 Main St",
    "city": "Seattle",
    "state": "WA",
    "postal_code": "98101",
    "country": "US"
  },
  "productType": "Online CESCL Certification"
}
```

### 2. Calculate Tax
```
POST /calculate-tax
```

**Request Body**:
```json
{
  "lineItems": [
    {
      "price": 5000,
      "reference": "L1"
    }
  ],
  "address": {
    "line1": "123 Main St",
    "city": "Seattle",
    "state": "WA",
    "postal_code": "98101",
    "country": "US"
  },
  "airID": "rec123456789"
}
```

**Response**:
```json
{
  "message": "Tax calculated successfully",
  "calculation": {
    "amount_total": 5425,
    "tax_amount_exclusive": 425,
    "tax_breakdown": [...],
    "calculation_id": "txcal_123456789"
  },
  "address_used": {
    "line1": "123 Main St",
    "city": "Seattle",
    "state": "WA",
    "postal_code": "98101",
    "country": "US"
  }
}
```

### 3. Submit Class Registration
```
POST /submit-class
```

**Enhanced Request Body**:
```json
{
  "SignedMemberName": "John Doe",
  "signedmemberemail": "john@example.com",
  "timestampField": "1234567890",
  "priceId": "price_123456789",
  "numberOfSeats": 2,
  "airtable-id": "rec123456789",
  "userAddress": {
    "line1": "123 Main St",
    "city": "Seattle",
    "state": "WA",
    "postal_code": "98101",
    "country": "US"
  }
}
```

**Response**:
```json
{
  "message": "Class registered successfully",
  "records": [...],
  "paymentRecord": {...},
  "checkoutUrl": "https://checkout.stripe.com/...",
  "classType": "online|offline",
  "requiresAddress": true|false
}
```

## Implementation Details

### Class Location Fields in Airtable

The system uses these Airtable fields to determine class location:

- `Local Association Name (from Class Location)`
- `City (from Class Location)`
- `State (from Class Location)`
- `Postal Code (from Class Location)`
- `Address (from Class Location)`

### Tax Calculation Logic

1. **Class Type Detection**:
   - Checks `Product Type` field for exact match
   - "Online" = Online class
   - "In person" = Offline class

2. **Address Resolution**:
   - **Online Classes**: Requires user address
   - **Offline Classes**: Uses class location if available, falls back to user address

3. **Stripe Integration**:
   - Uses Stripe Tax API for accurate tax calculation
   - Supports automatic tax calculation in checkout sessions
   - Handles both Payment Links (offline) and Checkout Sessions (online)

## Frontend Integration

### Step 1: Get Class Details
```javascript
// Get class tax requirements
const response = await fetch(`/class-tax-details/${airID}`);
const classDetails = await response.json();

if (classDetails.requiresAddress) {
  // Show address form for online classes
  showAddressForm();
} else {
  // Hide address form for offline classes
  hideAddressForm();
}
```

### Step 2: Calculate Tax
```javascript
// Calculate tax with appropriate address
const taxResponse = await fetch('/calculate-tax', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    lineItems: [{ price: 5000, reference: 'L1' }],
    address: userAddress, // Only required for online classes
    airID: airID
  })
});

const taxCalculation = await taxResponse.json();
```

### Step 3: Submit Registration
```javascript
// Submit class registration
const registrationResponse = await fetch('/submit-class', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    // ... other fields
    userAddress: userAddress, // Only for online classes
    airtable-id: airID
  })
});

const result = await registrationResponse.json();
if (result.requiresAddress && !userAddress) {
  // Handle missing address error
  showAddressError();
}
```

## Error Handling

### Missing Address for Online Classes
```json
{
  "message": "Address is required for online classes for tax calculation.",
  "requiresAddress": true,
  "classType": "online"
}
```

### Invalid Address
```json
{
  "message": "Invalid address. Please provide complete address information."
}
```

### Class Not Found
```json
{
  "message": "No matching class found for the provided Airtable ID."
}
```

## Benefits

1. **Automatic Tax Calculation**: No manual tax calculation needed
2. **Class-Specific Behavior**: Different handling for online vs offline classes
3. **User Experience**: Minimal input required for offline classes
4. **Compliance**: Accurate tax calculation based on appropriate location
5. **Flexibility**: Fallback to user address when class location unavailable

## Configuration

### Environment Variables
- `STRIPE_SECRET_KEY`: Stripe secret key for tax API
- `AIRTABLE_API_KEY`: Airtable API key for class data
- `AIRTABLE_BASE_ID`: Airtable base ID

### Airtable Setup
Ensure class records have:
- `Product Type` field with "Online" for online classes
- `Product Type` field with "In person" for offline classes
- Location fields populated for offline classes
- `Field ID` for unique class identification

## Testing

### Test Cases

1. **Online Class with User Address**:
   - Should require user address
   - Should calculate tax based on user address

2. **Offline Class with Class Location**:
   - Should not require user address
   - Should calculate tax based on class location

3. **Offline Class without Class Location**:
   - Should require user address as fallback
   - Should calculate tax based on user address

4. **Invalid Class ID**:
   - Should return appropriate error message

5. **Missing Required Fields**:
   - Should return validation errors 