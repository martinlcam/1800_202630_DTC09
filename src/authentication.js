// src/authentication.js
// ------------------------------------------------------------
// Contains reusable Firebase Authentication functions
// (login, signup, logout, and auth state checks).
// -------------------------------------------------------------

// Import the initialized Firebase Authentication object
// and the Firestore database connection
import { auth, db } from '/src/firebaseConfig.js';
// ** auth: your initialised Firebase Authentication object (who is logged in)
// ** db: your connection to the Firestore database

import { doc, getDoc, setDoc } from 'firebase/firestore';
// ** doc: points at ONE document by path (collection + ID), without reading it
// ** getDoc: reads that one document
// ** setDoc: creates or overwrites a document at an ID you choose

import {
  signInWithEmailAndPassword, // ** checks an email and password against Firebase Auth
  createUserWithEmailAndPassword, // ** creates a new Auth account (and logs it in)
  updateProfile, // ** changes the Auth user's profile (here: displayName)
  onAuthStateChanged, // ** listener that fires when login state is known or changes
  signOut, // ** ends the current session
} from 'firebase/auth';

// loginUser(email, password)
// -------------------------------------------------------------
// Logs an existing user into Firebase Authentication.
//
// Parameters:
//   email (string)    - user's email
//   password (string) - user's password
//
// Returns: Promise resolving to the user credential object.
// Usage:
//   await loginUser("user@example.com", "password123");
// -------------------------------------------------------------
export async function loginUser(email, password) {
  // Exported so loginSignup.js can call it. async because every Firebase call below takes time.

  const userCredential = await signInWithEmailAndPassword(auth, email, password);
  // ** (auth) sends the email and password to Firebase. If they're wrong it throws an error
  // (e.g. auth/invalid-credential), which the calling page catches. If right, it returns a
  // credential object containing .user, and the browser now stores the session.

  await ensureUserDocument(userCredential.user);
  // Makes sure this user has a document in Firestore (see section 3). Done at login so older
  // accounts that never got one are fixed automatically.

  return userCredential; // Hands the result back to the caller
}

// ensureUserDocument(user)
// -------------------------------------------------------------
// Creates the Firestore "users" document for the given Auth user
// if it doesn't exist yet. Called on both signup and login so every
// authenticated user always has a matching document.
//
// Parameters:
//   user (object) - the Firebase Auth user object
// -------------------------------------------------------------
async function ensureUserDocument(user) {
  // Not exported: only used inside this file. Creates users/{uid} if it's missing.
  // This is the document that profile.js, main.js and eachTip.js read for name, photo and favourites.

  try {
    const userRef = doc(db, 'users', user.uid);
    // ** Reference to users/{the user's Auth UID}. The document ID is the Auth ID, which is
    // how every page finds "my document". Nothing is read yet.

    const snapshot = await getDoc(userRef);
    // ** (read) fetches that document from Firestore

    if (!snapshot.exists()) {
      // ** Only continue if the document does NOT exist, so existing data is never overwritten
      await setDoc(userRef, {
        // ** (write) creates users/{uid} with these starting fields
        name: user.displayName || '', // Name from Auth, or empty text
        email: user.email, // Email from Auth
        country: 'Canada', // Default value
        school: 'BCIT', // Default value
      });
      console.log('Firestore user document created.'); // Debug message
    }
  } catch (error) {
    console.error('Error ensuring user document:', error);
    // ** Errors (such as permission-denied from your Firestore rules) are only logged.
    // Login still succeeds even if this write fails.
  }
}

// signupUser(name, email, password)
// -------------------------------------------------------------
// Creates a new user account with Firebase Authentication,
// then updates the user's profile with a display name.
//
// Parameters:
//   name (string)     - user's display name
//   email (string)    - user's email
//   password (string) - user's password
//
// Returns: the created user object.
// Usage:
//   const user = await signupUser("Alice", "alice@email.com", "secret");
// -------------------------------------------------------------
export async function signupUser(name, email, password) {
  const userCredential = await createUserWithEmailAndPassword(auth, email, password);
  // ** (auth) creates a new account in Firebase Auth and logs the user in.
  // Fails with auth/email-already-in-use or auth/weak-password if invalid.

  await updateProfile(userCredential.user, { displayName: name });
  // ** (auth) saves the name on the Auth user. This is the displayName that main.js and the
  // comment code use as user.displayName.

  await ensureUserDocument({ uid: userCredential.user.uid, email, displayName: name });
  // ** (firestore) creates the users/{uid} document. A plain object is passed with the name
  // because the local user object may not show the new displayName yet.

  return userCredential.user; // Returns the new user to the caller
}

// logoutUser()
// -------------------------------------------------------------
// Signs out the currently logged-in user and redirects them
// back to the login page (index.html).
//
// Usage:
//   await logoutUser();
// -------------------------------------------------------------
export async function logoutUser() {
  await signOut(auth);
  // ** (auth) ends the session and clears the saved login. After this, onAuthStateChanged
  // fires with user = null on every page that is listening.

  window.location.href = 'index.html'; // Sends the browser to the login page
}

// checkAuthState()
// -------------------------------------------------------------
// Observes changes in the user's authentication state (login/logout)
// and updates the UI or redirects accordingly.
//
// If the user is on "main.html":
//   - If logged in → displays "Hello, [Name]!"
//   - If not logged in → redirects to "index.html"
//
// This function should be called once when the page loads.
//
// Usage:
//   checkAuthState();
// -------------------------------------------------------------
export function checkAuthState() {
  // An older helper. Your current pages use onAuthReady instead.

  onAuthStateChanged(auth, (user) => {
    // ** Registers a listener: it runs when Firebase works out who is logged in and again
    // whenever someone logs in or out.

    if (window.location.pathname.endsWith('main.html')) {
      // Only act on main.html
      if (user) {
        const displayName = user.displayName || user.email; // Name, or email as a fallback
        $('#welcomeMessage').text(`Hello, ${displayName}!`); // jQuery: writes a greeting
      } else {
        window.location.href = 'index.html'; // Not logged in: redirect
      }
    }
  });
}

// onAuthReady(callback)
// -------------------------------------------------------------
// Wrapper for Firebase's onAuthStateChanged()
// Runs the given callback(user) when Firebase resolves or changes auth state.
// Useful for showing user info or redirecting after login/logout.
export function onAuthReady(callback) {
  return onAuthStateChanged(auth, callback);
  // ** Passes your callback straight to Firebase's login-state listener. Firebase calls it:
  //   1. once on page load, after it restores any saved session (user or null), and
  //   2. again every time the user logs in or out.
  // It returns an "unsubscribe" function that stops the listening if you ever call it.
}

// authErrorMessage(error)
// -------------------------------------------------------------
// Maps Firebase Auth error codes to short, user-friendly messages.
// Helps display clean error alerts instead of raw Firebase codes.
export function authErrorMessage(error) {
  const code = (error?.code || '').toLowerCase();
  // ** Firebase errors carry a .code like "auth/wrong-password". This reads it safely
  // (the ?. avoids a crash if error is undefined) and lowercases it.

  const map = {
    'auth/invalid-credential': 'Wrong email or password.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/user-not-found': 'No account found with that email.',
    'auth/wrong-password': 'Incorrect password.',
    'auth/too-many-requests': 'Too many attempts. Try again later.',
    'auth/email-already-in-use': 'Email is already in use.',
    'auth/weak-password': 'Password too weak (min 6 characters).',
    'auth/missing-password': 'Password cannot be empty.',
    'auth/network-request-failed': 'Network error. Try again.',
  };
  // Lookup table: each Firebase Auth error code maps to a friendly message

  return map[code] || 'Something went wrong. Please try again.';
  // Returns the matching message, or a generic one for any code not listed
}
