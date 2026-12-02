import { db } from './firebaseConfig.js';
// ** The Firestore connection. Every doc(db, ...) and collection(db, ...) below starts from it.

import { onAuthReady } from './authentication.js';
// ** Your wrapper around Firebase Auth's login listener. Calls back with the user, or null.

import { doc, getDoc, updateDoc } from 'firebase/firestore';
// ** doc: points at ONE document by path (no read yet)
// ** getDoc: reads one document
// ** updateDoc: changes specific fields of an existing document

import {
  collection, // ** points at a whole collection ("tips")
  getDocs, // ** reads many documents (query results)
  query, // ** builds a filtered request
  where, // ** one filter condition
  documentId, // ** lets a query filter by the document ID itself
  setDoc, // ** creates or overwrites a document
  arrayUnion, // ** adds a value to an array field, skipping duplicates
  arrayRemove, // ** removes a value from an array field
} from 'firebase/firestore';

import { updateProfile } from 'firebase/auth';
// ** FIREBASE AUTH (not Firestore): changes the Auth user's displayName

const fields = ['name', 'country', 'school', 'bio'];
// The profile fields stored in Firestore. Each matches an input id (nameInput, countryInput...).
// Email isn't here because it comes from Auth.

let currentUser = null; // The logged-in Firebase user. null until Auth reports back.
let favourites = []; // In-memory copy of favourite tip IDs, filled from Firestore

// page startup

onAuthReady(async function (user) {
  // ** Runs when Firebase Auth reports the login state (and again on login or logout)
  if (!user) {
    location.href = 'index.html'; // Not logged in: back to the login page
  } else {
    currentUser = user; // ** Save the Auth user (uid, email, displayName)

    const userDoc = await getDoc(doc(db, 'users', user.uid));
    // ** (read) fetches users/{your Auth UID}. It holds name, country, school, bio,
    // photoURL and favourites. There's no try/catch, so a permission error here would stop the page.

    const data = userDoc.data() || {}; // ** Its fields as an object, or {} if missing
    favourites = data.favourites || []; // ** Favourite tip IDs, used later to fill hearts

    showHeader(data.name || user.displayName || user.email, user.email);
    // Header name: Firestore name first, then the Auth name, then the email

    showAvatar(data.photoURL || null);
    // ** photoURL is the profile picture stored as base64 text in the Firestore document

    fields.forEach((field) => {
      document.getElementById(field + 'Input').value = data[field] || '';
      // ** Fills each input from the Firestore field of the same name ('' if the field doesn't exist)
    });

    displayFavourites(); // Draw favourite cards (needs favourites loaded first)
  }
});

// header and avatar

// Fill the header: first letter in the circle, name, email
function showHeader(name, email) {
  document.getElementById('avatar').textContent = name.charAt(0).toUpperCase();
  // First letter of the name, uppercased, in the fallback circle
  document.getElementById('profileName').textContent = name; // Name under the picture
  document.getElementById('profileEmail').textContent = email; // Email (from Auth)
}

function showAvatar(url) {
  const img = document.getElementById('avatarImg'); // The real photo element
  const fallback = document.getElementById('avatar'); // The letter circle
  if (url) {
    img.src = url; // Photo exists: show it (the base64 text from Firestore)
    img.classList.remove('d-none'); // Unhide the photo
    fallback.classList.add('d-none'); // Hide the letter circle
  } else {
    img.classList.add('d-none'); // No photo: hide the image
    fallback.classList.remove('d-none'); // Show the letter circle
  }
}

// profile picture upload

function resizeImage(file, size = 256) {
  // Crops the centre square and shrinks to 256x256. This matters for Firebase: the photo is saved
  // INSIDE the Firestore document, and a document can't exceed 1 MB.
  return new Promise((resolve, reject) => {
    const reader = new FileReader(); // Reads the chosen file into memory
    reader.onerror = reject; // File unreadable: the Promise fails
    reader.onload = () => {
      // File read: decode it as an image
      const img = new Image();
      img.onerror = reject; // Not a valid image: fail
      img.onload = () => {
        const canvas = document.createElement('canvas'); // Off-screen drawing surface
        canvas.width = size; // 256 wide
        canvas.height = size; // 256 tall
        const side = Math.min(img.width, img.height); // Largest centred square
        const sx = (img.width - side) / 2; // Left crop offset
        const sy = (img.height - side) / 2; // Top crop offset
        canvas.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, size, size);
        // Draws the cropped square scaled to 256x256
        resolve(canvas.toDataURL('image/jpeg', 0.8));
        // JPEG at 80% quality as a base64 text string. This is what gets stored.
      };
      img.src = reader.result; // Hands the file data to the invisible <img>
    };
    reader.readAsDataURL(file); // Starts reading the file
  });
}

async function handlePhotoChosen(event) {
  const file = event.target.files[0]; // The chosen file
  if (!file) return; // Nothing chosen: stop

  if (!file.type.startsWith('image/')) {
    // Only images
    alert('Please choose an image file.');
    return;
  }

  try {
    const dataUrl = await resizeImage(file); // Wait for resize to finish
    await setDoc(doc(db, 'users', currentUser.uid), { photoURL: dataUrl }, { merge: true });
    // ** (write) saves the picture text into users/{uid}.photoURL.
    // ** merge: true changes only photoURL and keeps name, favourites and the rest.
    // ** Your rule (request.auth.uid == uid) is what allows this write.
    showAvatar(dataUrl); // Show it right away (only after the save succeeded)
  } catch (error) {
    console.error('Error saving profile picture:', error);
    alert('Could not save your picture. Please try again.'); // e.g. permission-denied or too large
  }
  event.target.value = ''; // Lets the user pick the same file again
}

const changePhotoBtn = document.getElementById('changePhotoBtn'); // Camera button
const photoInput = document.getElementById('photoInput'); // Hidden file input
if (changePhotoBtn && photoInput) {
  changePhotoBtn.addEventListener('click', () => photoInput.click()); // Camera click opens the file picker
  photoInput.addEventListener('change', handlePhotoChosen); // File chosen: run the upload code
}

// editing and saving the profile

// ---- (1) What to do when Edit is clicked ----
function enableEdit() {
  fields.forEach((field) => (document.getElementById(field + 'Input').disabled = false)); // Unlock inputs
  document.getElementById('saveBtn').disabled = false; // Enable Save
  document.getElementById('nameInput').focus(); // Cursor in the name box
}

document.getElementById('editBtn').addEventListener('click', enableEdit); // Edit button unlocks the form

async function saveProfile(event) {
  event.preventDefault(); // Stop the form reloading the page

  const updates = {}; // Will become { name, country, school, bio }
  fields.forEach((field) => {
    updates[field] = document.getElementById(field + 'Input').value; // Collect each typed value
  });

  try {
    await updateDoc(doc(db, 'users', currentUser.uid), updates);
    // ** (write) (Firestore): changes those four fields on users/{uid}. photoURL and favourites
    // are untouched because they aren't in `updates`. Fails with not-found if the document is missing.

    await updateProfile(currentUser, { displayName: updates.name });
    // ** (write) (Firebase Auth): updates the Auth displayName too, so user.displayName is correct
    // elsewhere (new comments, "Posted by", the main page greeting fallback)

    fields.forEach((field) => (document.getElementById(field + 'Input').disabled = true)); // Lock again
    document.getElementById('saveBtn').disabled = true;
    showHeader(updates.name, currentUser.email); // Refresh the header with the new name
    const alertBox = document.getElementById('profileAlert');
    alertBox.textContent = 'Profile saved!'; // Confirmation message
    alertBox.classList.remove('d-none');
  } catch (error) {
    alert(`Error saving profile:\n${error.code || ''}\n${error.message || error}`);
    // ** Shows Firebase's error code and message (e.g. permission-denied, not-found)
  }
}

document.getElementById('profileForm').addEventListener('submit', saveProfile); // Submit runs saveProfile

// helpers

function truncate(text, max = 100) {
  if (!text) return '';
  return text.length <= max ? text : text.slice(0, max).trimEnd() + '...';
  // Cuts long text to 100 characters and adds "..."
}

function renderBadges(container, items) {
  container.innerHTML = ''; // Clear old badges
  items
    .filter((item) => item.text) // Skip empty values
    .forEach((item) => {
      const badge = document.createElement('span');
      badge.className = `badge rounded-pill ${item.className}`; // Pill + the colour class given
      badge.textContent = item.text; // Safe text, not HTML
      container.appendChild(badge);
    });
}

// favourite tip cards

async function displayFavourites() {
  const container = document.getElementById('tips-go-here'); // Where the cards go
  const cardTemplate = document.getElementById('tipCardTemplate'); // HTML blueprint for one card

  if (favourites.length === 0) {
    container.innerHTML =
      "<p class='text-muted'>You haven't favourited any tips yet. Go find some!</p>";
    return; // No favourites: no Firestore query is made
  }

  const q = query(collection(db, 'tips'), where(documentId(), 'in', favourites));
  // ** Query: tips whose document ID is in your favourites array. ONE request fetches them all.
  // Firestore allows at most 30 values in an "in" filter, so more than 30 favourites would fail.

  const querySnapshot = await getDocs(q);
  // ** (read) runs the query. There's no try/catch here, so an error only shows in the console.

  querySnapshot.forEach((doc) => {
    // `doc` shadows the imported doc() function here
    let newcard = cardTemplate.content.cloneNode(true); // Copy the template
    const tip = doc.data(); // ** The tip document's fields

    newcard.querySelector('.card-title').textContent = tip.name; // Title
    newcard.querySelector('.card-text').textContent = truncate(tip.details || '', 100); // Short description
    renderBadges(newcard.querySelector('.card-badges'), [
      { text: tip.category, className: 'text-bg-info' }, // Category pill
      { text: tip.type, className: 'text-bg-secondary' }, // Type pill
    ]);
    const cardImg = newcard.querySelector('.card-image');
    if (tip.image) {
      cardImg.src = tip.image; // Uploaded photo (base64 in Firestore)
    } else if (tip.code) {
      cardImg.src = `./images/${tip.code}.jpg`; // Seeded tips: a file in your images folder
    } else {
      cardImg.src = './images/default.jpg'; // Placeholder
    }
    cardImg.alt = `${tip.name} image`; // Alt text
    cardImg.onerror = () => {
      cardImg.style.display = 'none';
    }; // Hide the image if it fails to load
    newcard.querySelector('.read-more').href = `eachTip.html?docID=${doc.id}`;
    // ** doc.id is the tip's Firestore document ID. It goes in the URL so eachTip.js loads the right tip.
    setupHeart(newcard, doc.id); // Wire up the heart for this tip

    container.appendChild(newcard); // Put the card on the page
  });
}

// heart buttons

// Makes one card's heart work: filled if already a favourite, click to add or remove
function setupHeart(card, tipID) {
  const heart = card.querySelector('.fav-btn');
  if (favourites.includes(tipID)) {
    heart.classList.replace('bi-heart', 'bi-heart-fill');
    // Always true here (these are your favourites), so hearts start filled
  }
  heart.addEventListener('click', function () {
    toggleFavourite(heart, tipID);
  });
}

async function toggleFavourite(heart, tipID) {
  const userRef = doc(db, 'users', currentUser.uid);
  // ** Reference to users/{your UID}, the document holding your favourites array

  if (heart.classList.contains('bi-heart-fill')) {
    // Filled: remove from favourites
    await setDoc(userRef, { favourites: arrayRemove(tipID) }, { merge: true });
    // ** (write) the server removes tipID from the array, keeping your other fields
    heart.classList.replace('bi-heart-fill', 'bi-heart');
  } else {
    // Empty: add back
    await setDoc(userRef, { favourites: arrayUnion(tipID) }, { merge: true });
    // ** (write) the server adds tipID, skipping duplicates
    heart.classList.replace('bi-heart', 'bi-heart-fill');
  }
}
