// -------------------------------------------------------------
// src/loginSignup.js
// -------------------------------------------------------------
// Manages the login/signup form behaviour and redirects.
// -------------------------------------------------------------

import 'bootstrap/dist/css/bootstrap.min.css';
// Loads Bootstrap's styles so the buttons, alerts and `d-none` class work on this page

import 'bootstrap';
// Loads Bootstrap's JavaScript (hamburger menu and similar behaviour)

import '../styles/style.css';
// Loads your own stylesheet

import {
  loginUser,
  // ** Calls Firebase Auth to log in, then makes sure users/{uid} exists in Firestore
  signupUser,
  // ** Calls Firebase Auth to create the account, set the display name, and create users/{uid}
  authErrorMessage,
  // ** Turns a Firebase error code (like auth/wrong-password) into a friendly message
} from './authentication.js';

// --- Login and Signup Page ---
// Handles toggling between Login/Signup views and form submits
// using plain DOM APIs for simplicity and maintainability.

function initAuthUI() {
  // Everything is wrapped in one function so it only runs once the page's HTML exists
  // (see the last line of the file).

  const alertEl = document.getElementById('authAlert'); // The red error box at the top
  const loginView = document.getElementById('loginView'); // The whole login section
  const signupView = document.getElementById('signupView'); // The whole signup section
  const toSignupBtn = document.getElementById('toSignup'); // "Sign up" link under the login form
  const toLoginBtn = document.getElementById('toLogin'); // "Login" link under the signup form
  const loginForm = document.getElementById('loginForm'); // The login <form>
  const signupForm = document.getElementById('signupForm'); // The signup <form>
  const redirectUrl = 'main.html'; // Where to go after a successful login or signup

  // --- Helper Functions ---
  // Toggle element visibility
  function setVisible(el, visible) {
    el.classList.toggle('d-none', !visible);
    // Adds Bootstrap's d-none (hidden) when visible is false, removes it when true
  }

  let errorTimeout; // Remembers the auto-hide timer so it can be cancelled

  function showError(msg) {
    alertEl.textContent = msg || ''; // Puts the message in the red box (textContent: no HTML injection)
    alertEl.classList.remove('d-none'); // Shows the box
    clearTimeout(errorTimeout); // Cancels any earlier timer so messages don't vanish early
    errorTimeout = setTimeout(hideError, 5000); // Hides the box again after 5 seconds
  }

  function hideError() {
    alertEl.classList.add('d-none'); // Hides the box
    alertEl.textContent = ''; // Clears the text
    clearTimeout(errorTimeout); // Stops the timer
  }

  function setSubmitDisabled(form, disabled) {
    const submitBtn = form?.querySelector('[type="submit"]'); // Finds the form's submit button (?. = skip if form is missing)
    if (submitBtn) submitBtn.disabled = disabled;
    // Greys out the button while Firebase is working, so a double-click can't send two requests
  }

  // --- Event Listeners ---
  // Toggle buttons (switch between login & signup)
  toSignupBtn?.addEventListener('click', (e) => {
    // When "Sign up" is clicked...
    e.preventDefault(); // ...stop the link jumping to "#"
    hideError(); // Clear any old error
    setVisible(loginView, false); // Hide the login section
    setVisible(signupView, true); // Show the signup section
    signupView?.querySelector('input')?.focus(); // Put the cursor in the first signup field
  });

  toLoginBtn?.addEventListener('click', (e) => {
    // Same thing in reverse
    e.preventDefault();
    hideError();
    setVisible(signupView, false);
    setVisible(loginView, true);
    loginView?.querySelector('input')?.focus();
  });

  // Login form submit
  loginForm?.addEventListener('submit', async (e) => {
    // Runs when the login form is submitted (Enter or the Login button). async because it awaits Firebase.
    e.preventDefault(); // Stop the browser reloading the page
    hideError(); // Clear old errors

    const email = document.querySelector('#loginEmail')?.value?.trim() ?? '';
    // The typed email with spaces trimmed ('' if the field is missing)
    const password = document.querySelector('#loginPassword')?.value ?? '';
    // The typed password (not trimmed, since spaces could be part of it)

    if (!email || !password) {
      showError('Please enter your email and password.');
      return; // Stop here: nothing is sent to Firebase
    }

    setSubmitDisabled(loginForm, true); // Disable the button while waiting

    try {
      await loginUser(email, password);
      // 🔥 FIREBASE AUTH: sends the email and password to Firebase. Inside loginUser:
      //    1. signInWithEmailAndPassword checks them and saves the session in the browser
      //    2. ensureUserDocument reads users/{uid} in Firestore and creates it if missing
      // If the credentials are wrong, loginUser throws and the catch below runs.

      location.href = redirectUrl;
      // Only reached on success: goes to main.html. The session is already saved, so
      // onAuthReady on that page will see the user as logged in.
    } catch (err) {
      showError(authErrorMessage(err));
      // 🔥 Reads Firebase's error code (e.g. auth/invalid-credential) and shows a friendly message
      console.error(err); // Full Firebase error in the console for debugging
    } finally {
      setSubmitDisabled(loginForm, false); // Always re-enable the button, success or failure
    }
  });

  // Signup form submit
  signupForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideError();

    const name = document.querySelector('#signupName')?.value?.trim() ?? ''; // Typed full name
    const email = document.querySelector('#signupEmail')?.value?.trim() ?? ''; // Typed email
    const password = document.querySelector('#signupPassword')?.value ?? ''; // Typed password

    if (!name || !email || !password) {
      showError('Please fill in name, email, and password.');
      return; // Nothing sent to Firebase if anything is empty
    }

    setSubmitDisabled(signupForm, true);

    try {
      await signupUser(name, email, password);
      // ** FIREBASE AUTH + FIRESTORE. Inside signupUser:
      //    1. createUserWithEmailAndPassword creates the account and logs the user in
      //    2. updateProfile saves the name as the Auth displayName
      //    3. ensureUserDocument creates users/{uid} in Firestore (name, email, country, school)
      // Fails with auth/email-already-in-use or auth/weak-password (password under 6 characters).

      location.href = redirectUrl; // Success: go to main.html
    } catch (err) {
      showError(authErrorMessage(err)); // ** Friendly message for the Firebase error code
      console.error(err);
    } finally {
      setSubmitDisabled(signupForm, false);
    }
  });
}

// --- Initialize UI on DOMContentLoaded ---
document.addEventListener('DOMContentLoaded', initAuthUI);
// Runs initAuthUI once the browser has built the page, so every getElementById above finds its element
