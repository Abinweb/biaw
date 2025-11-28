// controllers/memberController.js

const { base, checkCompanyId, checkCompanyIds, checkCompanyIdAndMemberType } = require('../models/airtableModel');
const { checkMemberstackEmail, createMemberInMemberstack, updateMemberstack } = require('../models/memberstackModel');
const { sendEmail, transporter } = require('../services/emailService');
const generateOTP = require('../utils/generateOTP');
const formatDate = require('../utils/formatDate');
const { processAndUpdateRecords } = require('../services/planService');

// Helper function to add timeout to async operations
function withTimeout(promise, timeoutMs = 15000) {
  const timeoutPromise = new Promise((_, reject) => {
    setTimeout(() => reject(new Error(`Operation timeout after ${timeoutMs}ms`)), timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]);
}

// POST /send-otp
exports.sendOtp = async (req, res) => {
  const firstName = req.body["First Name"] || req.body.firstName || req.body["first-Name-3"] || req.body["First-Name"] || req.body["first-Name"] || "";
  const lastName = req.body["Last Name 3"] || req.body.lastName || req.body["Last-Name-3"] || "";
  const companyName = req.body["Company Name"] || req.body.companyName || req.body["Company-Name"] || "";
  const email = (req.body["Email 3"] || req.body.email || req.body["Email-3"] || "").toLowerCase().trim();
  const Pin = req.body.Pin || req.body.pin || "";

  if (!email) {
    return res.status(400).json({ error: "Email is required." });
  }

  const membershipCompanyId = Pin;
  const otp = generateOTP();
  let memberType = "";
  try {
    console.log(`Starting OTP process for email: ${email}`);
    
    // Add timeout wrapper for company ID check
    if (membershipCompanyId) {
      try {
        memberType = await withTimeout(checkCompanyId(membershipCompanyId), 10000);
        if (!memberType) {
          return res.status(400).json({ error: "Invalid Company ID." });
        }
        console.log(`Company ID validated: ${memberType}`);
      } catch (error) {
        console.error("Error checking company ID:", error);
        return res.status(500).json({ error: "Failed to validate Company ID.", details: error.message });
      }
    }

    // Check existing records in Biaw.com Accounts table FIRST with timeout
    console.log("Checking existing member records...");
    const existingMemberRecords = await withTimeout(
      base("Biaw.com Accounts")
        .select({ filterByFormula: `LOWER({Email Address}) = "${email.replace(/"/g, '\\"')}"` })
        .firstPage(),
      15000
    );

    // If user exists in Biaw.com Accounts table, send email and return immediately
    if (existingMemberRecords.length > 0) {
      const existingMemberRecord = existingMemberRecords[0];
      const firstName = existingMemberRecord.fields["First Name"] || firstName;
      const lastName = existingMemberRecord.fields["Last Name"] || lastName;
      const emailAddress = existingMemberRecord.fields["Email Address"] || email;
      const emailSubject = "Email Address Already in Use for Account Creation.";
      const emailBody = `Dear ${firstName} ${lastName},\n\nThank you for your interest in creating an account on our website. We noticed that the email address ${emailAddress} you used is already associated with an existing account.\n\nUnfortunately, you cannot use the same email to create multiple accounts. If you've forgotten your password, you can easily reset it by following the "Forgot Password" link on the login page.\n\nIf you need further assistance, please feel free to reach out to our support team.\n\nThank you for your understanding.\n\nBest regards,\nBIAW Support Team.`;
      try {
        await withTimeout(
          transporter.sendMail({
            from: `BIAW <${process.env.EMAIL_USER}>`,
            to: emailAddress,
            subject: emailSubject,
            text: emailBody
          }),
          10000
        );
        console.log("Email sent successfully to existing member");
      } catch (emailError) {
        console.error("Email sending failed for existing member:", emailError);
        // Continue with the process
      }
      return res.status(400).json({ error: "Email already in use." });
    }

    // Check existing records in AIRTABLE_TABLE_NAME4 (only if not found in Biaw.com Accounts)
    console.log("Checking existing records in registration table...");
    const existingRecords = await withTimeout(
      base(process.env.AIRTABLE_TABLE_NAME4)
        .select({ filterByFormula: `LOWER({Email}) = "${email.replace(/"/g, '\\"')}"` })
        .firstPage(),
      15000
    );

    let emailSubject = "Verify your account.";
    let emailText = `Hello ${firstName || "User"} ${lastName || ""},\n\nThank you for joining! To finish signing up, Please verify your email.\n\nYour verification is below -- enter it in your open browser window and we'll get you signed in!\n\nYour OTP code is: ${otp}\n\nTo complete your verification, please click the following link:\n\nhttps://biaw.com/account-verification?memberType=${encodeURIComponent(memberType)}\n\nIf you didn't request this email, please ignore it.\n\nWelcome and thanks!\n\n`;
    let emailHtml = `<p>Hello ${firstName || "User"} ${lastName || ""},</p><p>Thank you for joining! To finish signing up, please verify your email.</p><p>Your verification code is: <strong>${otp}</strong></p><p>To complete your verification, please click the link below:</p><p><a href="https://biaw.com/account-verification?memberType=${encodeURIComponent(memberType)}">Click here to verify your email</a></p><p>If you didn't request this email, please ignore it.</p><p>Welcome and thanks!</p>`;

    // Check if user exists in either table
    if (existingRecords.length > 0) {
      const existingRecord = existingRecords[0];
      const verificationStatus = existingRecord.fields["Verification Status"];
      if ((!verificationStatus || verificationStatus === "Not Verified")) {
        console.log("Updating existing record with new OTP...");
        await withTimeout(
          base(process.env.AIRTABLE_TABLE_NAME4).update([{
            id: existingRecord.id,
            fields: {
              "Verification Code": otp,
              "First Name": firstName,
              "Last Name": lastName,
              "Company": companyName,
              "Membership Company ID": membershipCompanyId,
            },
          }]),
          15000
        );
        emailSubject = "Your Updated OTP Code";
        emailText = `Hello ${firstName || "User"} ${lastName || ""},\n\nIt seems you've already tried to register with us but didn't complete the verification process. No worries! We've generated a new OTP for you to complete your registration.\n\nYour new OTP code is: ${otp}\n\nTo complete your verification, please click the following link:\n\nhttps://biaw.com/account-verification?memberType=${encodeURIComponent(memberType)}\n\nIf you didn't request this email, please ignore it.\n\nWelcome and thanks!\n\n`;
        emailHtml = `<p>Hello ${firstName || "User"} ${lastName || ""},</p><p>It seems you've already tried to register with us but didn't complete the verification process. No worries! We've generated a new OTP for you to complete your registration.</p><p>Your new OTP code is: <strong>${otp}</strong></p><p>To complete your verification, please click the link below:</p><p><a href="https://biaw.com/account-verification?memberType=${encodeURIComponent(memberType)}">Click here to verify your email</a></p><p>If you didn't request this email, please ignore it.</p><p>Welcome and thanks!</p>`;
      } else if (verificationStatus === "Verified") {
        // Send 'Email Address Already in Use for Account Creation' email
        const firstName = existingRecord.fields["First Name"] || "";
        const lastName = existingRecord.fields["Last Name"] || "";
        const emailAddress = existingRecord.fields["Email"] || email;
        const emailSubject = "Email Address Already in Use for Account Creation.";
        const emailBody = `Dear ${firstName} ${lastName},\n\nThank you for your interest in creating an account on our website. We noticed that the email address ${emailAddress} you used is already associated with an existing account.\n\nUnfortunately, you cannot use the same email to create multiple accounts. If you've forgotten your password, you can easily reset it by following the "Forgot Password" link on the login page.\n\nIf you need further assistance, please feel free to reach out to our support team.\n\nThank you for your understanding.\n\nBest regards,\nBIAW Support Team.`;
        try {
          await withTimeout(
            transporter.sendMail({
              from: `BIAW <${process.env.EMAIL_USER}>`,
              to: emailAddress,
              subject: emailSubject,
              text: emailBody
            }),
            10000
          );
          console.log("Email sent successfully to verified user");
        } catch (emailError) {
          console.error("Email sending failed for verified user:", emailError);
          // Continue with the process
        }
        return res.status(400).json({ error: "Email already in use." });
      } else {
        return res.status(400).json({ error: "Email already in use." });
      }
    } else {
      // User doesn't exist in either table, create new record
      console.log("Creating new record...");
      await withTimeout(
        base(process.env.AIRTABLE_TABLE_NAME4).create([
          {
            fields: {
              "First Name": firstName,
              "Last Name": lastName,
              "Email": email,
              "Company": companyName,
              "Membership Company ID": membershipCompanyId,
              "Verification Code": otp,
              "Verification Status": "Not Verified",
            },
          },
        ]),
        15000
      );
    }
    
    // Send email with timeout and retry logic
    console.log("Sending OTP email...");
    try {
      await withTimeout(
        transporter.sendMail({
          from: `BIAW <${process.env.EMAIL_USER}>`,
          to: email,
          subject: emailSubject,
          text: emailText,
          html: emailHtml,
        }),
        10000 // Reduced timeout to 10 seconds
      );
      console.log("Email sent successfully");
    } catch (emailError) {
      console.error("Email sending failed:", emailError);
      // Continue with the process even if email fails
      // The OTP is still generated and stored in Airtable
      console.log("Continuing despite email failure - OTP is stored in database");
    }
    
    console.log("OTP process completed successfully");
    res.status(200).json({ 
      message: "OTP process completed successfully", 
      otp, 
      memberType,
      note: "OTP has been generated and stored. Check your email for verification details."
    });
  } catch (error) {
    console.error("Error sending OTP:", error);
    res.status(500).json({ error: "Failed to send OTP or add data to Airtable", details: error.message });
  }
};

// POST /verify-otp
exports.verifyOtp = async (req, res) => {
  const { email, otp, memberType } = req.body;
  const normalizedEmail = email ? email.toLowerCase().trim() : "";
  try {
    const records = await base(process.env.AIRTABLE_TABLE_NAME4)
      .select({ filterByFormula: `AND(LOWER({Email}) = '${normalizedEmail.replace(/'/g, "''")}', {Verification Code} = '${otp.replace(/'/g, "''")}')` })
      .firstPage();
    if (records.length === 0) {
      return res.status(400).json({ error: "Invalid email or OTP." });
    }
    return res.status(200).json({
      message: "OTP verified successfully.",
      email: normalizedEmail,
      memberType
    });
  } catch (error) {
    console.error("Error verifying OTP:", error.message);
    res.status(500).json({
      error: "Server error while verifying OTP.",
      details: error.message,
    });
  }
};

// POST /set-password
exports.setPassword = async (req, res) => {
  const { password, confirmPassword, email, memberType, membershipCompanyId } = req.body;
  const normalizedEmail = email ? email.toLowerCase().trim() : "";
  
  console.log(`Starting set-password process for email: ${normalizedEmail}`);
  
  try {
    if (!password || !confirmPassword || !normalizedEmail) {
      return res.status(400).json({ error: "Password, Confirm Password, and Email are required." });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: "Passwords do not match." });
    }

    console.log("Step 1: Looking up user in Airtable...");
    // Add timeout wrapper for Airtable query
    const records = await withTimeout(
      base(process.env.AIRTABLE_TABLE_NAME4)
        .select({ filterByFormula: `LOWER({Email}) = '${normalizedEmail.replace(/'/g, "''")}'` })
        .firstPage(),
      10000 // 10 second timeout
    );
    
    if (records.length === 0) {
      return res.status(404).json({ error: "User not found in Airtable." });
    }
    
    const record = records[0];
    const {
      "First Name": firstName,
      "Last Name": lastName,
      "Company": company,
      "Membership Company ID": existingCompanyId,
    } = record.fields;
    
    console.log("Step 2: Creating Memberstack member...");
    const memberData = {
      email: normalizedEmail,
      password,
      customFields: {
        "first-name": firstName || "",
        "last-name": lastName || "",
        "company": company || "N/A",
        "companyid": membershipCompanyId || existingCompanyId || "",
        "user-type": memberType ? "Member" : "Non-Member",
        "mbr-type": memberType || "",
        "director": "Non-Director",
      },
      plans: [
        {
          planId: memberType
            ? "pln_member-6rbu0fhl"
            : "pln_non-member-1ibv0fnj"
        }
      ]
    };
    
    // Add timeout wrapper for Memberstack API call
    const memberstackResponse = await withTimeout(
      createMemberInMemberstack(memberData),
      15000 // 15 second timeout
    );
    
    if (memberstackResponse.error) {
      throw new Error(memberstackResponse.error);
    }
    
    console.log("Step 3: Updating Airtable record...");
    // Add timeout wrapper for Airtable update
    await withTimeout(
      base(process.env.AIRTABLE_TABLE_NAME4).update(record.id, {
        "Member ID": memberstackResponse.data.id,
        "Verification Status": "Verified",
      }),
      10000 // 10 second timeout
    );
    
    console.log("Step 4: Preparing email...");
    let emailSubject = "Welcome! Your Account Has Been Successfully Verified";
    let emailText = `Dear ${firstName} ${lastName},\n\nCongratulations! Your account has been successfully Verified. We're excited to have you as part of our community.\n\nYou can now log in using your email ${normalizedEmail} and explore all the features we offer. If you ever need any assistance or have any questions, feel free to reach out to our support team.\n\nThank you for joining us, and we look forward to providing you with an excellent experience!\n\nBest regards,\nBIAW Support Team`;
    let emailHtml = `<p>Dear ${firstName} ${lastName},</p><p>Congratulations! Your account has been successfully Verified. We're excited to have you as part of our community.</p><p>You can now log in using your email ${normalizedEmail} and explore all the features we offer. If you ever need any assistance or have any questions, feel free to reach out to our support team.</p><p>Thank you for joining us, and we look forward to providing you with an excellent experience!</p><p>Best regards,<br>BIAW Support Team</p>`;
    
    if (!memberType) {
      emailSubject = "Welcome! Your Account Has Been Successfully Verified";
      emailText = `Dear ${firstName} ${lastName},\n\nCongratulations! Your account has been successfully Verified. We're excited to have you as part of our community.\n\nYou can now log in using your email ${normalizedEmail} and explore all the features we offer.\n\n Currently, your membership type is Non-member. If you'd like to upgrade your profile, you'll need to verify your account with your company ID.\n\nIf you've forgotten your company ID, you can request it using your registered email. Simply follow this link to request your company ID\n\nhttps://biaw.com/find-your-company-id.\n\nIf you ever need any assistance or have any questions, feel free to reach out to our support team.\n\nBest regards,\nBIAW Support Team`;
      emailHtml = `<p>Dear ${firstName} ${lastName},</p><p>Congratulations! Your account has been successfully Verified. We're excited to have you as part of our community.</p><p>If you have any questions or need further assistance, feel free to reach out to our support team.</p><p>You can now log in using your email ${normalizedEmail} and explore all the features we offer.</p><p>Currently, your membership type is Non-member. If you'd like to upgrade your profile, you'll need to verify your account with your company ID.</p><p>If you've forgotten your company ID, you can request it using your registered email. Simply follow this link to <a href="https://biaw.com/find-your-company-id">request your company ID</a>.</p><p>If you ever need any assistance or have any questions, feel free to reach out to our support team.</p><p>Best regards,<br>BIAW Support Team</p>`;
    }
    
    console.log("Step 5: Sending email (non-blocking)...");
    // Send email asynchronously without blocking the response
    withTimeout(
      transporter.sendMail({
        from: `BIAW <${process.env.EMAIL_USER}>`,
        to: normalizedEmail,
        subject: emailSubject,
        text: emailText,
        html: emailHtml,
      }),
      5000 // 5 second timeout for email
    ).catch(emailError => {
      console.error("Email sending failed (non-critical):", emailError);
      // Don't throw error for email failures
    });
    
    console.log("Step 6: Sending success response...");
    res.status(200).json({
      message: "Member created successfully in Memberstack. Welcome email will be sent shortly.",
      memberstackResponse: {
        id: memberstackResponse.data?.id,
        email: memberstackResponse.data?.email
      },
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error("Error in set-password:", error.message);
    console.error("Full error:", error);
    
    // Determine what actually failed based on error message
    let errorMessage = "An error occurred during account setup.";
    let details = error.message;
    
    if (error.message.includes("timeout") || error.message.includes("Timeout")) {
      errorMessage = "Request timed out. Please try again.";
      details = "The operation took too long to complete. This may be due to network issues.";
    } else if (error.message.includes("Memberstack") || error.message.includes("member")) {
      errorMessage = "Failed to create Memberstack account.";
      details = "There was an issue creating your account in Memberstack.";
    } else if (error.message.includes("Airtable") || error.message.includes("airtable")) {
      errorMessage = "Database update failed.";
      details = "Your account was created but there was an issue updating the database.";
    }
    
    // Send response immediately on error
    res.status(500).json({
      error: errorMessage,
      details: details,
      timestamp: new Date().toISOString()
    });
  }
};

// POST /update-company-id
exports.updateCompanyId = async (req, res) => {
  const { email, companyId } = req.body;
  const normalizedEmail = email ? email.toLowerCase().trim() : "";
  if (!normalizedEmail || !companyId) {
    return res.status(400).json({ error: "Email and Company ID are required." });
  }
  try {
    const companyData = await checkCompanyIds(companyId);
    if (!companyData) {
      return res.status(400).json({ error: "Invalid Company ID." });
    }
    const { values, selected } = companyData;
    if (values.length > 1) {
      // sendNotificationEmail logic can be moved to emailService if needed
      await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: "abinjosephonline.in@gmail.com",
        subject: `User Registration Update: Multiple Records with Company ID ${companyId}`,
        text: `Dear\n\nWe wanted to inform you that a user has successfully registered with Company ID ${companyId} and has been upgraded to the ${selected} account type.\n\nDuring our database review, we identified multiple records in our Airtable database associated with the same Company ID.The ID is associated with multiple values: ${values.join(", ")}\n\nBest regards,\nBIAW Support Team.`
      });
    }
    const memberType = selected;
    const userRecords = await base("Biaw.com Accounts")
      .select({ filterByFormula: `LOWER({Email Address}) = '${normalizedEmail.replace(/'/g, "''")}'` })
      .firstPage();
    if (userRecords.length === 0) {
      return res.status(404).json({ error: "User not found in Airtable." });
    }
    const userRecord = userRecords[0];
    // await base(process.env.AIRTABLE_TABLE_NAME4).update(userRecord.id, {
    //   "Membership Company ID": companyId,
    // });
    const memberId = userRecord.fields["Member ID"];
    if (!memberId) {
      return res.status(404).json({ error: "Member ID not found in Airtable." });
    }

    // Update member custom fields
    const memberstackUpdateUrl = `https://admin.memberstack.com/members/${memberId}`;
    const headers = {
      "X-API-KEY": process.env.MEMBERSTACK_API_KEY,
      "Content-Type": "application/json",
    };

    await require('axios').patch(
      memberstackUpdateUrl,
      {
        customFields: {
          "companyid": companyId,
          "mbr-type": memberType,
          "user-type": memberType ? "Member" : "Non-Member"
        }
      },
      { headers }
    );

    // Handle plan changes using dedicated plan management endpoints
    if (memberType) {
      // User is upgrading to member - add member plan and remove non-member plan
      try {
        // Add member plan
        await require('axios').post(
          `https://admin.memberstack.com/members/${memberId}/add-plan`,
          {
            planId: "pln_member-6rbu0fhl"
          },
          { headers }
        );
        console.log(`Added member plan for user ${email}`);
      } catch (error) {
        console.error(`Error adding member plan for ${email}:`, error.response?.data || error.message);
      }

      try {
        // Remove non-member plan
        await require('axios').post(
          `https://admin.memberstack.com/members/${memberId}/remove-plan`,
          {
            planId: "pln_non-member-1ibv0fnj"
          },
          { headers }
        );
        console.log(`Removed non-member plan for user ${email}`);
      } catch (error) {
        console.error(`Error removing non-member plan for ${email}:`, error.response?.data || error.message);
      }
    }

    const firstName = userRecord.fields["First Name"] || "";
    const lastName = userRecord.fields["Last Name"] || "";
    const emailAddress = (userRecord.fields["Email"] || normalizedEmail).toLowerCase().trim();
    const emailSubject = "Profile Updated Successfully - Welcome as a Member!";
    const emailBody = `Dear ${firstName} ${lastName},\n\nCongratulations! Your profile has been successfully updated, and you are now Upgraded as a ${memberType} of BIAW.\n\nFeel free to contact us at (360) 352-7800 if you need further assistance. Thank you!\n\nBest regards,\nBIAW Support Team`;
    await transporter.sendMail({
      from: `BIAW <${process.env.EMAIL_USER}>`,
      to: emailAddress,
      subject: emailSubject,
      text: emailBody
    });
    const memberRecords = await base("Biaw.com Accounts")
      .select({ filterByFormula: `LOWER({Email Address}) = '${normalizedEmail.replace(/'/g, "''")}'` })
      .firstPage();
    if (memberRecords.length === 0) {
      return res.status(404).json({ error: "Member not found in the 'Members' table." });
    }
    const memberRecord = memberRecords[0];
    await base("Biaw.com Accounts").update(memberRecord.id, {
      "Company ID Used": companyId,
      "User": memberType,
      "UserType": "Member",
      "Membership Status": "Member"
    });
    res.status(200).json({ message: "Company ID updated successfully." });
  } catch (error) {
    console.error("Error updating Company ID:", error.message);
    res.status(500).json({ error: "Failed to update Company ID.", details: error.message });
  }
};

// POST /submit
exports.submit = async (req, res) => {
  const { email } = req.body;
  const normalizedEmail = email ? email.toLowerCase().trim() : "";
  if (!normalizedEmail) {
    return res.status(400).json({ error: 'Email is required' });
  }
  try {
    const records = await base(process.env.AIRTABLE_TABLE_NAME2)
      .select({ filterByFormula: `LOWER({Contact Email Address}) = "${normalizedEmail.replace(/"/g, '\\"')}"` })
      .firstPage();
    if (records.length === 0) {
      await transporter.sendMail({
        from: `BIAW <${process.env.EMAIL_USER}>`,
        to: normalizedEmail,
        subject: 'Company ID is Not found',
        text: `Dear Member\n\nWe attempted to retrieve your Company ID, unfortunately, we could not find your email address ${normalizedEmail} in our database of members from local homebuilding associations.\n\nIf you believe this is an error or if you recently joined a local association, please provide us with additional details or reach out to your local homebuilding association.
        \nYou can find your local association here:\n 
        https://www.biaw.com/join-locally \n\nFeel free to contact us at (360) 352-7800 if you need further assistance. Thank you!
        \nBest regards,\nBIAW Support Team`,
      });
      return res.status(200).json({ message: 'Email not found. Notification sent.' });
    }
    const companyID = records[0].fields['Company ID'];
    await transporter.sendMail({
      from: `BIAW <${process.env.EMAIL_USER}>`,
      to: normalizedEmail,
      subject: 'Found Your Company ID',
      text: `Dear Member\n\nThank you for reaching out to us.\n\nYour Company ID is: ${companyID} \n\nIf you ever need any assistance or have any questions, feel free to reach out to our support team.\n\nBest regards,\nBIAW Support Team`,
    });
    res.status(200).json({ message: 'Company ID sent to the email.' });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: 'An error occurred' });
  }
};

// POST /api/directors
exports.handleDirectorsWebhook = async (req, res) => {
  try {
    const record = req.body;
    console.log('Received webhook from Airtable:', record);
    const {
      id,
      fields: {
        Email: email,
        'First Name': firstName,
        'Last Name': lastName,
        'Company Name': companyName,
        'Company ID': companyId,
        Password,
        User,
        'Create Account': createAccount,
        Director,
      }
    } = record;
    const normalizedEmail = email ? email.toLowerCase().trim() : "";
    if (!firstName || !lastName || !companyName || !Password || !normalizedEmail) {
      console.log(`Missing required fields for email: ${normalizedEmail}. First Name, Last Name, and Company Name are required.`);
      return res.status(400).json({
        error: 'Missing required fields',
        details: 'First Name, Last Name, and Company Name are required'
      });
    }
    const userType = User?.name || User || '';
    if ((companyId && !userType) || (!companyId && userType)) {
      console.log(`Company ID and User must both be present or both be empty for email: ${normalizedEmail}`);
      return res.status(400).json({
        error: 'Company ID and User mismatch',
        details: 'If Company ID is present, User must also be present, and vice versa.'
      });
    }
    const cleanedPassword = Password ? Password.trim() : '';
    if (!cleanedPassword || cleanedPassword.length < 8) {
      console.log(`Password for ${normalizedEmail} is invalid (must be at least 8 characters). Skipping...`);
      return res.status(400).json({
        error: 'Invalid password',
        details: 'Password must be at least 8 characters long'
      });
    }
    if (companyId && userType) {
      const isValidCombo = await checkCompanyIdAndMemberType(companyId, userType);
      if (!isValidCombo) {
        console.log(`Invalid Company ID and Member Type combination: ${companyId}, ${userType} for email: ${normalizedEmail}`);
        return res.status(400).json({
          error: 'Invalid Company ID and Member Type',
          details: 'The provided Company ID and Member Type combination does not exist in our records'
        });
      }
    }
    const createAccountStatus = createAccount?.name || createAccount;
    if (createAccountStatus === 'Create/update') {
      let memberId = await checkMemberstackEmail(normalizedEmail);
      
      // Build customFields, only including user and user-type if User is provided
      const customFields = {
        "first-name": firstName,
        "last-name": lastName,
        "company": companyName,
        director: Director ? "Director" : "Non-Director",
      };
      
      // Only add companyid if Company ID is provided in webhook
      if (companyId && companyId.trim() !== "") {
        customFields["companyid"] = companyId;
      }
      
      // Only add user and user-type if User is provided in webhook
      if (User && (User.name || User).trim() !== "") {
        customFields["user-type"] = userType;
        customFields["mbr-type"] = userType ? "Member" : "Non-Member";
      }
      
      const memberData = {
        email: normalizedEmail,
        password: cleanedPassword,
        customFields,
        plans: [
          {
            planId: userType
              ? "pln_member-6rbu0fhl"
              : "pln_non-member-1ibv0fnj"
          }
        ]
      };
      if (memberId) {
        console.log(`Memberstack member found for ${email}. Updating...`);

        // 1. Fetch current user-type before update
        let currentUserType = "Non-Member";
        try {
          const memberstackRes = await require('axios').get(
            `https://admin.memberstack.com/members/${memberId}`,
            { headers: { "X-API-KEY": process.env.MEMBERSTACK_API_KEY, "Content-Type": "application/json" } }
          );
          currentUserType = memberstackRes.data?.customFields?.["user-type"] || "Non-Member";
        } catch (err) {
          console.error("Could not fetch current Memberstack user-type:", err.response?.data || err.message);
        }

        // 2. Update the member using your model function
        await updateMemberstack(memberId, memberData);

        // 3. Plan management based on whether User is provided in webhook
        if (User && (User.name || User).trim() !== "") {
          // User is provided - check for upgrade from Non-Member to Member
          const newUserType = userType ? "Member" : "Non-Member";
          if (currentUserType === "Non-Member" && newUserType === "Member") {
            try {
              // Add member plan
              await require('axios').post(
                `https://admin.memberstack.com/members/${memberId}/add-plan`,
                { planId: "pln_member-6rbu0fhl" },
                { headers: { "X-API-KEY": process.env.MEMBERSTACK_API_KEY, "Content-Type": "application/json" } }
              );
              console.log(`Added member plan for user ${email}`);
            } catch (error) {
              console.error(`Error adding member plan for ${email}:`, error.response?.data || error.message);
            }

            try {
              // Remove non-member plan
              await require('axios').post(
                `https://admin.memberstack.com/members/${memberId}/remove-plan`,
                { planId: "pln_non-member-1ibv0fnj" },
                { headers: { "X-API-KEY": process.env.MEMBERSTACK_API_KEY, "Content-Type": "application/json" } }
              );
              console.log(`Removed non-member plan for user ${email}`);
            } catch (error) {
              console.error(`Error removing non-member plan for ${email}:`, error.response?.data || error.message);
            }
          }
        }
        // If User is null/empty, don't change the user type or plans - preserve existing values
      } else {
        console.log(`No Memberstack member found for ${normalizedEmail}. Creating new member...`);
        const newMemberResponse = await createMemberInMemberstack({
          email: normalizedEmail,
          password: cleanedPassword,
          customFields: memberData.customFields,
          plans: memberData.plans
        });
        const newMemberId = newMemberResponse?.data?.id || newMemberResponse?.id || "";
        if (newMemberId) {
          await require('../models/airtableModel').updateAirtableAfterCreatingMember(id, newMemberId, normalizedEmail, cleanedPassword, firstName, lastName);

          // SEND THE NEW ACCOUNT EMAIL HERE
          const subject = "Account Created - Action Required to Set Password";
          const body = `Dear ${firstName} ${lastName},\nI hope this email finds you well.\nWe are pleased to inform you that you now have access to the BIAW Board of Directors meeting materials. As part of this transition, a dedicated account has been created for you on our platform specifically for directors.\nTo complete your registration and gain access, please set your password by following the link below:\nhttps://biaw.com/login\nFeel free to contact us at (360) 352-7800 if you need further assistance. Thank you!\nBest regards,\nBIAW Support.`;
          await transporter.sendMail({
            from: `BIAW <${process.env.EMAIL_USER}>`,
            to: normalizedEmail,
            subject,
            text: body
          });
        } else {
          console.error('Failed to create new Memberstack member. Skipping Airtable update.');
          return res.status(500).json({ error: 'Failed to create Memberstack member' });
        }
      }
      const memberRecords = await base("Biaw.com Accounts")
        .select({ filterByFormula: `LOWER({Email Address}) = '${normalizedEmail.replace(/'/g, "''")}'` })
        .firstPage();
      const userTypeForMembers = userType ? "Member" : "Non-Member";
      const safeCompanyId = companyId || null;
      const safeMemberType = userType || null;
      if (memberRecords.length > 0) {
        const memberRecord = memberRecords[0];
        const existingData = memberRecord.fields;
        const updatedData = {
          "Company ID Used": safeCompanyId,
        };
        
        if (User && (User.name || User).trim() !== "") {
          updatedData.User = userType || null;
          updatedData.UserType = userType ? "Member" : "Non-Member";
          updatedData["Membership Status"] = userType ? "Member" : "Non-Member";
        }
        
        const hasChanges = Object.entries(updatedData).some(
          ([key, value]) => existingData[key] !== value
        );
        if (hasChanges) {
          await base("Biaw.com Accounts").update(memberRecord.id, updatedData);
          console.log(`Updated 'Members' table for email: ${normalizedEmail}`);
        } else {
          console.log(`No changes detected for email: ${normalizedEmail}. Skipping update.`);
        }

        // Always send the director email based on the webhook value
        const createdTime = record.createdTime || new Date().toISOString();
        let directorSubject, directorBody;
        if (Director === true) {
          directorSubject = "BIAW Board of Directors Access";
          directorBody = `Dear ${firstName} ${lastName},\n\nWe are pleased to inform you that, effective ${formatDate(createdTime, "MM/DD/YYYY")}, you now have access to the BIAW Board of Directors meeting materials.\nThank you for your hard work and dedication, and for the significant contributions you have made to our organization. We look forward to seeing you at our next board meeting!\n\nIf you have any questions, please contact Kristi Dohring at kristid@biaw.com or (360) 352-7800 x 113. Thank you!\n\nBest regards,\nBIAW Support.`;
        } else {
          directorSubject = "Notice of Removal from BIAW Board of Directors Access";
          directorBody = `Dear ${firstName} ${lastName},\n\nWe regret to inform you that, as of ${formatDate(createdTime, "MM/DD/YYYY")}, your access to the BIAW Board of Directors meeting materials has been removed in accordance with the organization's guidelines and policies.\n\nWe appreciate the contributions you have made during your time as Director and thank you for your service.\nIf you have any questions, please contact Kristi Dohring at kristid@biaw.com or (360) 352-7800 x 113. Thank you!\n\nBest regards,\nBIAW Support.`;
        }
        try {
          await transporter.sendMail({
            from: `BIAW <${process.env.EMAIL_USER}>`,
            to: normalizedEmail,
            subject: directorSubject,
            text: directorBody
          });
          console.log(`Sent director email: ${directorSubject} to ${normalizedEmail}`);
        } catch (err) {
          console.error("Error sending director email:", err);
        }
      } else {
        console.warn(`No matching record found in 'Members' table for email: ${normalizedEmail}`);
      }

      let finalMemberId = memberId;
      if (!finalMemberId) {
        // If memberId is not set (i.e., just created), try to fetch it again
        finalMemberId = await checkMemberstackEmail(normalizedEmail);
      }

       await base("Director Access").update(id, {
        "Member ID": finalMemberId,
        "Create Account": "Created/Updated"
      });
      

      res.status(200).json({ message: 'Record processed successfully' });
    } else {
      console.log(`Skipping record for email: ${normalizedEmail} (Create Account is not 'Create/update')`);
      res.status(200).json({ message: 'Record skipped - Create Account is not Create/update' });
    }
  } catch (error) {
    console.error('Error processing webhook:', error);
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
};

// POST /api/create-memberstack-account
exports.createMemberstackAccount = async (req, res) => {
  try {
    const record = req.body;
    console.log('Received Airtable data for Memberstack account creation:', record);
    const {
      id,
      fields: {
        'First Name': firstName,
        'Last Name': lastName,
        'Email': email,
        'Company Name': companyName,
        'Company ID': companyId,
        'User': user,
        'Phone Number': phoneNumber,
        'User Type': userType,
        'Password': password,
        'Create Account': createAccount
      }
    } = record;
    
    // Normalize email to lowercase and trim whitespace
    const cleanedEmail = email ? email.toLowerCase().trim() : '';
    
    const createAccountStatus = createAccount?.name || createAccount;
    if (createAccountStatus !== 'Create New Account') {
      console.log(`Skipping record for email: ${cleanedEmail} (Create Account is not 'Create New Account')`);
      return res.status(200).json({ message: 'Record skipped - Create Account is not Create New Account' });
    }
    if (!firstName || !cleanedEmail || !password) {
      console.log(`Missing required fields for email: ${cleanedEmail}`);
      await base(process.env.AIRTABLE_TABLE_NAME5).update([
        {
          id: id,
          fields: { "Create Account": "Missing Required Fields" }
        }
      ]);
      return res.status(400).json({
        error: 'Missing required fields',
        details: 'First Name, Last Name, Email, Company Name, and Password are required'
      });
    }
    // Check if user already exists in Memberstack
    const existingMemberId = await checkMemberstackEmail(cleanedEmail);
    if (existingMemberId) {
      console.log(`User with email ${cleanedEmail} already exists in Memberstack`);
      try {
        console.log(`Updating Airtable record ${id} with "Email ID already registered"`);
        console.log(`Using table: ${process.env.AIRTABLE_TABLE_NAME5}`);

        await base(process.env.AIRTABLE_TABLE_NAME5).update([
          {
            id: id,
            fields: { "Create Account": "Email ID already registered" }
          }
        ]);
        console.log(`Successfully updated Airtable record ${id}`);
      } catch (updateError) {
        console.error('Error updating Airtable record:', updateError);
        console.error('Airtable table name:', process.env.AIRTABLE_TABLE_NAME5);
      }
      return res.status(400).json({
        error: 'User already exists',
        details: 'Email ID already registered in Memberstack'
      });
    }
    const cleanedPassword = password.trim();
    if (cleanedPassword.length < 8) {
      console.log(`Password for ${cleanedEmail} is invalid (must be at least 8 characters)`);
      return res.status(400).json({
        error: 'Invalid password',
        details: 'Password must be at least 8 characters long'
      });
    }
    const User = user?.name || user || '';
    
    // Determine if user should get Member or Non-Member plan
    // Only Member plan if BOTH Company ID and User are available
    const hasCompanyId = companyId && companyId.trim() !== "";
    const hasUser = User && (User.name || User).trim() !== "";
    const shouldBeMember = hasCompanyId && hasUser;
    
    const memberData = {
      email: cleanedEmail,
      password: cleanedPassword,
      customFields: {
        "first-name": firstName,
        "last-name": lastName,
        "company": companyName,
        "companyid": companyId || "",
        "mbr-type": User || "",
        "user-type": shouldBeMember ? "Member" : "Non-Member",
        "director": "Non-Director",
        "phone-number": phoneNumber || ""
      },
      plans: [
        {
          planId: shouldBeMember
            ? "pln_member-6rbu0fhl"
            : "pln_non-member-1ibv0fnj"
        }
      ]
    };
    const memberstackResponse = await createMemberInMemberstack(memberData);
    if (memberstackResponse.error) {
      console.error('Failed to create Memberstack member:', memberstackResponse.error);

      // // If the error is "email-already-in-use", update Airtable accordingly
      // if (
      //   memberstackResponse.error.code === 'email-already-in-use' ||
      //   memberstackResponse.error.message?.toLowerCase().includes('already taken')
      // ) {
      //   try {
      //     await base(process.env.AIRTABLE_TABLE_NAME5).update([
      //       {
      //         id: id,
      //         fields: { "Create Account": "Email ID already registered" }
      //       }
      //     ]);
      //     console.log(`Updated Airtable record ${id} with "Email ID already registered" due to email-already-in-use error`);
      //   } catch (updateError) {
      //     console.error('Error updating Airtable record for email-already-in-use:', updateError);
      //   }
      //   return res.status(400).json({
      //     error: 'User already exists',
      //     details: 'Email ID already registered in Memberstack'
      //   });
      // }

      // // Otherwise, return the generic error
      return res.status(500).json({
        error: 'Failed to create Memberstack member',
        details: memberstackResponse.error
      });
    }
    const memberId = memberstackResponse.data?.id;
    if (!memberId) {
      return res.status(500).json({
        error: 'No Member ID returned',
        details: 'Memberstack did not return a valid Member ID'
      });
    }
    await base(process.env.AIRTABLE_TABLE_NAME5).update([
      {
        id: id,
        fields: {
          "Member ID": memberId,
          "Create Account": "Account Created",
          "User Type": shouldBeMember ? "Member" : "Non-member",
        }
      }
    ]);
    console.log(`Successfully created Memberstack account for ${cleanedEmail} with Member ID: ${memberId}`);
    res.status(200).json({
      message: 'Memberstack account created successfully',
      memberId: memberId,
      email: cleanedEmail
    });
  } catch (error) {
    console.error('Error creating Memberstack account:', error);

    res.status(500).json({
      error: 'Internal server error',
      details: error.message
    });
  }
};

exports.processAirtableUpdates = async (req, res) => {
  try {
    // Accept either a single record or an array of records
    const records = Array.isArray(req.body) ? req.body : [req.body];
    await require('../services/planService').processAndUpdateRecords(records);
    res.status(200).json({ message: 'Airtable and Memberstack records processed successfully.' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to process records', details: error.message });
  }
};

// POST /track-click - Track clicks on minutes and agendas
exports.trackClick = async (req, res) => {
  try {
        const { documentType, documentName, meetingName, userId, userEmail, slug } = req.body;
        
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

    // Check if user already has a record for the same document type and user
    let existingRecord = null;
    try {
      const today = new Date().toISOString().split('T')[0];
      console.log(`Looking for existing record for user: ${finalUserId} on ${today}, slug: ${slug || 'no slug'}, documentName: ${documentName}`);
      
      // Get all records and filter manually to debug
      const allRecords = await base("Click Tracking").select().all();
      console.log(`Total records in table: ${allRecords.length}`);
      
      // Find existing record based on user, document name, and slug logic
      existingRecord = allRecords.find(record => {
        const recordUserId = record.fields["User ID"];
        const recordSlug = record.fields["Slug"];
        const recordDocumentName = record.fields["Document Name"];
        
        console.log(`Checking record: User=${recordUserId}, Slug=${recordSlug}, DocumentName=${recordDocumentName}`);
        
        // Match user ID first
        if (recordUserId !== finalUserId) {
          return false;
        }
        
        // For Agenda Tab (no slug), match by document name and user
        if (!slug && documentName === "Agenda Tab") {
          return recordDocumentName === "Agenda Tab" && (!recordSlug || recordSlug === null || recordSlug === "");
        }
        
        // For documents with slug, match by user + slug
        if (slug) {
          return recordSlug === slug;
        }
        
        // For other documents without slug, match by document name and user
        return recordDocumentName === documentName && (!recordSlug || recordSlug === null || recordSlug === "");
      });
      
      if (existingRecord) {
        console.log(`✅ Found existing record for user ${finalUserId} with documentName ${documentName}, slug: ${slug || 'no slug'}`);
      } else {
        console.log(`❌ No existing record found for user ${finalUserId} with documentName ${documentName}, slug: ${slug || 'no slug'} - will create new record`);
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
      
      // Add slug field if provided
      if (slug) {
        initialFields["Slug"] = slug;
        console.log(`✅ Adding slug to new record: ${slug}`);
      } else {
        console.log(`❌ No slug provided for new record`);
      }
      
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
      
      console.log(`📊 COMPLETE FIELDS FOR NEW RECORD:`, JSON.stringify(initialFields, null, 2));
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
      console.log("❌ Click Tracking table error:", airtableError.message);
      console.log("❌ Error details:", JSON.stringify(airtableError, null, 2));
      
      // Check if it's a field name error
      if (airtableError.message && airtableError.message.includes('Slug')) {
        console.log("❌ SLUG FIELD ERROR: The 'Slug' field might not exist in your Airtable table");
        console.log("❌ Please check if the field name is correct in your Airtable 'Click Tracking' table");
      }
      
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