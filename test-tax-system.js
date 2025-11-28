// Test script for Tax Calculation System
// This script can be used to test the tax calculation endpoints

const BASE_URL = 'http://localhost:3000'; // Update with your server URL

class TaxSystemTester {
  constructor() {
    this.testResults = [];
  }

  async runAllTests() {
    console.log('🧪 Starting Tax Calculation System Tests...\n');
    
    try {
      await this.testGetClassTaxDetails();
      await this.testCalculateTaxOnline();
      await this.testCalculateTaxOffline();
      await this.testSubmitClassRegistration();
      
      this.printTestResults();
    } catch (error) {
      console.error('❌ Test suite failed:', error);
    }
  }

  async testGetClassTaxDetails() {
    console.log('📋 Test 1: Get Class Tax Details');
    
    try {
      // Test with a sample class ID (replace with actual class ID)
      const airID = 'rec123456789';
      const response = await fetch(`${BASE_URL}/class-tax-details/${airID}`);
      const data = await response.json();
      
      if (response.ok) {
        console.log('✅ Success:', data);
        this.testResults.push({
          test: 'Get Class Tax Details',
          status: 'PASS',
          details: data
        });
      } else {
        console.log('❌ Failed:', data);
        this.testResults.push({
          test: 'Get Class Tax Details',
          status: 'FAIL',
          details: data
        });
      }
    } catch (error) {
      console.log('❌ Error:', error.message);
      this.testResults.push({
        test: 'Get Class Tax Details',
        status: 'ERROR',
        details: error.message
      });
    }
  }

  async testCalculateTaxOnline() {
    console.log('\n📋 Test 2: Calculate Tax for Online Class');
    
    try {
      const requestBody = {
        lineItems: [
          { price: 5000, reference: 'L1' } // $50.00
        ],
        address: {
          line1: '123 Main St',
          city: 'Seattle',
          state: 'WA',
          postal_code: '98101',
          country: 'US'
        },
        airID: 'rec123456789' // Replace with actual online class ID
      };

      const response = await fetch(`${BASE_URL}/calculate-tax`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });
      
      const data = await response.json();
      
      if (response.ok) {
        console.log('✅ Success:', data);
        this.testResults.push({
          test: 'Calculate Tax Online',
          status: 'PASS',
          details: data
        });
      } else {
        console.log('❌ Failed:', data);
        this.testResults.push({
          test: 'Calculate Tax Online',
          status: 'FAIL',
          details: data
        });
      }
    } catch (error) {
      console.log('❌ Error:', error.message);
      this.testResults.push({
        test: 'Calculate Tax Online',
        status: 'ERROR',
        details: error.message
      });
    }
  }

  async testCalculateTaxOffline() {
    console.log('\n📋 Test 3: Calculate Tax for Offline Class');
    
    try {
      const requestBody = {
        lineItems: [
          { price: 5000, reference: 'L1' } // $50.00
        ],
        airID: 'rec987654321' // Replace with actual offline class ID
      };

      const response = await fetch(`${BASE_URL}/calculate-tax`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });
      
      const data = await response.json();
      
      if (response.ok) {
        console.log('✅ Success:', data);
        this.testResults.push({
          test: 'Calculate Tax Offline',
          status: 'PASS',
          details: data
        });
      } else {
        console.log('❌ Failed:', data);
        this.testResults.push({
          test: 'Calculate Tax Offline',
          status: 'FAIL',
          details: data
        });
      }
    } catch (error) {
      console.log('❌ Error:', error.message);
      this.testResults.push({
        test: 'Calculate Tax Offline',
        status: 'ERROR',
        details: error.message
      });
    }
  }

  async testSubmitClassRegistration() {
    console.log('\n📋 Test 4: Submit Class Registration');
    
    try {
      const formData = new FormData();
      formData.append('SignedMemberName', 'John Doe');
      formData.append('signedmemberemail', 'john@example.com');
      formData.append('timestampField', Math.floor(Date.now() / 1000).toString());
      formData.append('priceId', 'price_123456789');
      formData.append('numberOfSeats', '2');
      formData.append('airtable-id', 'rec123456789');
      formData.append('pricePerSeat', '50.00');
      formData.append('field-2', 'member123');
      formData.append('class-url', 'https://example.com/class');
      
      // Add user address for online class
      const userAddress = {
        line1: '123 Main St',
        city: 'Seattle',
        state: 'WA',
        postal_code: '98101',
        country: 'US'
      };
      formData.append('userAddress', JSON.stringify(userAddress));

      const response = await fetch(`${BASE_URL}/submit-class`, {
        method: 'POST',
        body: formData
      });
      
      const data = await response.json();
      
      if (response.ok) {
        console.log('✅ Success:', data);
        this.testResults.push({
          test: 'Submit Class Registration',
          status: 'PASS',
          details: data
        });
      } else {
        console.log('❌ Failed:', data);
        this.testResults.push({
          test: 'Submit Class Registration',
          status: 'FAIL',
          details: data
        });
      }
    } catch (error) {
      console.log('❌ Error:', error.message);
      this.testResults.push({
        test: 'Submit Class Registration',
        status: 'ERROR',
        details: error.message
      });
    }
  }

  printTestResults() {
    console.log('\n📊 Test Results Summary:');
    console.log('========================');
    
    const passed = this.testResults.filter(r => r.status === 'PASS').length;
    const failed = this.testResults.filter(r => r.status === 'FAIL').length;
    const errors = this.testResults.filter(r => r.status === 'ERROR').length;
    
    console.log(`✅ Passed: ${passed}`);
    console.log(`❌ Failed: ${failed}`);
    console.log(`💥 Errors: ${errors}`);
    
    console.log('\n📋 Detailed Results:');
    this.testResults.forEach((result, index) => {
      const status = result.status === 'PASS' ? '✅' : result.status === 'FAIL' ? '❌' : '💥';
      console.log(`${index + 1}. ${status} ${result.test}: ${result.status}`);
      if (result.status !== 'PASS') {
        console.log(`   Details: ${JSON.stringify(result.details)}`);
      }
    });
  }
}

// Run tests if this script is executed directly
if (typeof window === 'undefined') {
  // Node.js environment
  const tester = new TaxSystemTester();
  tester.runAllTests();
} else {
  // Browser environment
  window.TaxSystemTester = TaxSystemTester;
  console.log('🧪 TaxSystemTester loaded. Run: new TaxSystemTester().runAllTests()');
}

// Example usage in browser console:
// const tester = new TaxSystemTester();
// tester.runAllTests(); 