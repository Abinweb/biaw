// Fixed Account Verification and Password Setup Script
// Corrected version with proper variable naming

document.addEventListener("DOMContentLoaded", () => {
    // DOM Elements
    const signUpMailID = document.getElementById("signUpMailID");
    const passwordInput = document.getElementById("passwordInput");
    const newPassword = document.getElementById("newPassword");
    const confirmPassword = document.getElementById("confirmPassword");
    const codeVerifyBtn = document.getElementById("codeVerifyBtn");
    const verificationButton = document.getElementById("verificationButton");
    const openEye = document.getElementById("openEye");
    const codeVerifyBlock = document.getElementById("codeVerifyBlock");
    const newPasswordBlock = document.getElementById("newPasswordBlock");
    const successMessage = document.querySelector(".SuccessMessage");
    const errorMessage = document.querySelector(".ErrorMessage");
    const passwordErrorBlock = document.querySelector(".passwordErrorBlock");

    // Global variables
    let actualPassword = "";

    // Utility Functions
    const setMessage = (element, message, isSuccess = true) => {
        if (element) {
            element.textContent = message;
            element.classList.remove("hide");
            
            if (isSuccess) {
                element.classList.add("success");
                element.classList.remove("error");
            } else {
                element.classList.add("error");
                element.classList.remove("success");
            }
        } else {
            console.error(`Element not found to set message: ${message}`);
        }
    };

    // Password validation function
    function validatePassword(password) {
        const hasLowercase = /[a-z]/.test(password);
        const hasUppercase = /[A-Z]/.test(password);
        const hasNumbers = /\d/.test(password);
        const hasSpecialChars = /[!@#$%^&*(),.?":{}|<>]/.test(password);
        const hasMinLength = password.length >= 8;
        
        return hasLowercase && hasUppercase && hasNumbers && hasSpecialChars && hasMinLength;
    }

    // Mask password input
    function maskPassword() {
        const maskedPassword = "*".repeat(actualPassword.length);
        newPassword.value = maskedPassword;
    }

    // Event Listeners

    // New Password Input Handler
    newPassword.addEventListener("input", (event) => {
        const inputData = event.data;
        const currentLength = newPassword.value.length;
        
        if (inputData === null && currentLength < actualPassword.length) {
            // Backspace or delete
            actualPassword = actualPassword.slice(0, -1);
        } else if (inputData) {
            // New character added
            actualPassword += inputData;
        }
        
        maskPassword();
        
        if (validatePassword(actualPassword)) {
            newPassword.classList.remove("invalid");
            newPassword.classList.add("valid");
        } else {
            newPassword.classList.remove("valid");
            newPassword.classList.add("invalid");
        }
    });

    // Confirm Password Input Handler
    confirmPassword.addEventListener("input", () => {
        if (confirmPassword.value === actualPassword && validatePassword(actualPassword)) {
            confirmPassword.classList.remove("invalid");
            confirmPassword.classList.add("valid");
            verificationButton.disabled = false;
        } else {
            confirmPassword.classList.remove("valid");
            confirmPassword.classList.add("invalid");
            verificationButton.disabled = true;
        }
    });

    // Show/Hide Password Toggle
    openEye.addEventListener("click", () => {
        newPassword.value = actualPassword;
        openEye.style.display = "none";
        
        setTimeout(() => {
            maskPassword();
            openEye.style.display = "block";
        }, 2000);
    });

    // OTP Verification Handler
    codeVerifyBtn.addEventListener("click", async (event) => {
        event.preventDefault();
        
        const email = signUpMailID.value.trim();
        const otp = passwordInput.value.trim();
        
        if (email && otp) {
            try {
                const response = await fetch("https://biaw-member-test.onrender.com/verify-otp", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        email: email,
                        otp: otp
                    })
                });
                
                const result = await response.json();
                
                if (response.ok) {
                    // Store verified email in session
                    sessionStorage.setItem("verifiedEmail", email);
                    
                    // Hide OTP block, show password block
                    codeVerifyBlock.classList.add("hide");
                    newPasswordBlock.classList.remove("hide");
                    
                    setMessage(successMessage, "OTP verified successfully!");
                    
                    // Handle member type
                    let memberType = localStorage.getItem("memberType");
                    if (!memberType) {
                        memberType = result.memberType || new URLSearchParams(window.location.search).get("memberType");
                        if (memberType) {
                            localStorage.setItem("memberType", memberType);
                        }
                    }
                } else {
                    console.error("Server error:", response.status, result);
                    
                    if (result.error === "Invalid email or OTP.") {
                        const errorElement = document.querySelector("#error-messages");
                        if (errorElement) {
                            errorElement.textContent = result.error;
                            errorElement.style.display = "block";
                        }
                    }
                }
            } catch (error) {
                console.error("Error verifying OTP:", error);
                setMessage(errorMessage, "An error occurred. Please try again.", false);
            }
        } else {
            alert("Please enter both Email and OTP.");
        }
    });

    // Password Setup Handler - FIXED VERSION
    verificationButton.addEventListener("click", async (event) => {
        event.preventDefault();
        
        const password = actualPassword.trim();
        const confirmPass = confirmPassword.value.trim();
        const verifiedEmail = sessionStorage.getItem("verifiedEmail");
        const memberType = localStorage.getItem("memberType");
        
        if (password && confirmPass) {
            // Check if passwords match
            if (password !== confirmPass) {
                setMessage(errorMessage, "Passwords do not match.", false);
                confirmPassword.classList.remove("valid");
                confirmPassword.classList.add("invalid");
                return;
            }
            
            // Validate password strength
            if (validatePassword(password)) {
                try {
                    console.log("Sending password setup request...");
                    
                    const response = await fetch("https://biaw-member-test.onrender.com/set-password", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            password: password,
                            confirmPassword: confirmPass,
                            email: verifiedEmail,
                            memberType: memberType
                        })
                    });
                    
                    console.log("Response status:", response.status);
                    console.log("Response ok:", response.ok);
                    
                    const result = await response.json();
                    console.log("Response data:", result);
                    
                    if (response.ok) {
                        setMessage(successMessage, "Password set successfully!");
                        
                        setTimeout(() => {
                            window.location.href = "https://cookie-test-environment.webflow.io/verification-successful";
                        }, 1000);
                    } else {
                        console.error("Password setup failed:", result);
                        setMessage(errorMessage, result.error || "Failed to set password. Please try again.", false);
                    }
                } catch (error) {
                    console.error("Error setting password:", error);
                    setMessage(errorMessage, "An error occurred. Please try again.", false);
                }
            } else {
                setMessage(errorMessage, "Use a combination of uppercase, lowercase, numbers, and special characters.", false);
            }
        } else {
            setMessage(passwordErrorBlock, "Please enter both Password and Confirm Password.", false);
        }
    });
});
