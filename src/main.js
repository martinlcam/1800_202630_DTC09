import { onAuthReady } from '/src/authentication.js';
// ** Your wrapper around Firebase Auth's login listener. Calls back with the user, or null.

import { db } from '/src/firebaseConfig.js';
// ** The Firestore connection. Every doc(db, ...) and collection(db, ...) below starts from it.

import {
  collection,
  getDocs,
  doc,
  getDoc,
  setDoc,
  arrayUnion,
  arrayRemove,
  deleteDoc,
} from 'firebase/firestore';
// ** collection: points at a whole collection ("tips")
// ** getDocs: reads many documents
// ** doc: points at ONE document by path
// ** getDoc: reads one document
// ** setDoc: creates or overwrites a document
// ** arrayUnion / arrayRemove: add or remove a value in an array field
// ** deleteDoc: deletes a document
// (addDoc is missing from this list. See bug 1.)

let currentUser = null;
// Holds the logged-in Firebase user. null until Firebase Auth reports back.

// seeding default tips

// Write tips to Firestore
function addTipData() {
  const tipsRef = collection(db, 'tips'); // ** Points at the "tips" collection
  // ** (write) creates one new tip document with an auto-generated ID.
  // The same call repeats for tip2 to tip8 with different text. The `code` field
  // (tip1...tip8) is what later picks the image file ./images/tip1.jpg etc.
  // They aren't awaited, so all eight writes fire at once.
  addDoc(tipsRef, {
    code: 'tip1',
    name: 'Check Image Details',
    category: 'Image',
    type: 'AI',
    details: 'Look for blurry edges, distorted objects, unusual fingers, or unnatural lighting.',
  });
  addDoc(tipsRef, {
    code: 'tip2',
    name: 'Verify the Image Source',
    category: 'Image',
    type: 'AI',
    details: 'Check whether the image comes from a trusted website or reliable source.',
  });
  addDoc(tipsRef, {
    code: 'tip3',
    name: 'Caught in an image scam?',
    category: 'Image',
    type: 'AI',
    details:
      'Save evidence, Check images, protect yourself, Stop payments, Report it, Spread awareness.',
  });
  addDoc(tipsRef, {
    code: 'tip4',
    name: 'Reverse Image Search',
    category: 'Image',
    type: 'AI',
    details:
      'Use reverse image search to find the original image and check where it was published.',
  });
  addDoc(tipsRef, {
    code: 'tip5',
    name: 'Protect your photos',
    category: 'Image',
    type: 'Phishing/Scams',
    details:
      'Be careful when sharing personal photos online. Scammers may copy, edit, or misuse your images without permission. Review your privacy settings and limit who can access your photos.',
  });
  addDoc(tipsRef, {
    code: 'tip6',
    name: 'Recognize Fake profiles',
    category: 'Image',
    type: 'Social Media',
    details:
      "Be cautious of accounts with stolen photos, very few posts, suspicious usernames, or inconsistent information. Verify the person's identity before trusting them.",
  });
  addDoc(tipsRef, {
    code: 'tip7',
    name: 'Report Suspicious images',
    category: 'Image',
    type: 'Social Media',
    details:
      'If you discover a suspicious image, fake profile, or image scam, report iyt to the platform. Save evidence before blocking the account. Report can help protect other people too',
  });
  addDoc(tipsRef, {
    code: 'tip8',
    name: 'Do not Trust Images Immediately',
    category: 'Image',
    type: 'Phishing/Scams',
    details: 'Pause and verify before believing, sharing, or acting on an image.',
  });
}

// Seeds the "tips" collection with initial data if it is empty
async function seedHikes() {
  // Name left over from the hikes project; it seeds tips.
  const tipsRef = collection(db, 'tips'); // ** Points at "tips"
  const querySnapshot = await getDocs(tipsRef);
  // ** (read) downloads every document in "tips" just to check if any exist.

  if (querySnapshot.empty) {
    // ** True only if the collection has zero documents
    console.log('Tips collection is empty. Seeding data...');
    addTipData(); // ** Writes the eight default tips
  } else {
    console.log('Tips collection already contains data. Skipping seed.');
  }
}

seedHikes();
// Runs immediately when the file loads, before onAuthReady, so before login is known.

// page helpers

let favourites = [];
// In-memory copy of the user's favourite tip IDs, filled from Firestore users/{uid} later.

function showName(name) {
  const el = document.getElementById('name-goes-here'); // The greeting <span> in main.html
  if (el) el.textContent = name + '!'; // Writes "Name!" (skipped if missing)
}

// favourite buttons

function setupHeart(card, tipID) {
  const heart = card.querySelector('.fav-btn'); // This card's heart icon
  if (!heart) return; // Template has no heart: skip

  if (favourites.includes(tipID)) {
    heart.classList.replace('bi-heart', 'bi-heart-fill');
    // The ID is in the favourites array loaded from Firestore, so show a filled heart
  }

  heart.addEventListener('click', function (event) {
    event.preventDefault(); // Don't trigger any surrounding link
    event.stopPropagation(); // Don't let the click reach the card
    toggleFavourite(heart, tipID);
  });
}

async function toggleFavourite(heart, tipID) {
  const userRef = doc(db, 'users', currentUser.uid);
  // ** Reference to users/{your Auth UID}, the document that stores your favourites array

  try {
    if (heart.classList.contains('bi-heart-fill')) {
      // Currently a favourite: remove it
      await setDoc(userRef, { favourites: arrayRemove(tipID) }, { merge: true });
      // ** (write) the server removes tipID from the array. merge: true keeps your other
      // fields (name, photoURL...) and creates the document if it's missing.
      favourites = favourites.filter((id) => id !== tipID); // Keep the local copy in sync
      heart.classList.replace('bi-heart-fill', 'bi-heart'); // Icon changes only after success
    } else {
      // Not a favourite: add it
      await setDoc(userRef, { favourites: arrayUnion(tipID) }, { merge: true });
      // ** (write) the server adds tipID, skipping duplicates
      favourites.push(tipID);
      heart.classList.replace('bi-heart', 'bi-heart-fill');
    }
  } catch (error) {
    console.error('Error toggling favourite:', error);
    // ** Typical failure: permission-denied from your users/{uid} rule. The icon stays as it was.
  }
}

// delete button

function setupDelete(card, cardColumn, tipID, tip) {
  const deleteBtn = card.querySelector('.delete-tip');
  if (!deleteBtn) return;

  if (!currentUser || tip.owner !== currentUser.uid) return;
  // ** Shows Delete only if the tip's stored `owner` field equals your Auth UID.
  // Seeded tips have no owner, so nobody sees it for them. This check is cosmetic.

  deleteBtn.classList.remove('d-none'); // Reveal the hidden button
  deleteBtn.addEventListener('click', async function (event) {
    event.preventDefault();
    event.stopPropagation();
    if (!confirm(`Delete "${tip.name}"?`)) return; // Ask first; stop if cancelled

    try {
      await deleteDoc(doc(db, 'tips', tipID));
      // ** (delete) removes tips/{tipID}. Your Firestore rule (owner == request.auth.uid)
      // is what really enforces ownership, so editing the page can't bypass it.
      cardColumn.remove(); // Take the card off the page
    } catch (error) {
      console.error('Error deleting tip:', error);
      alert('Could not delete this tip.'); // e.g. permission-denied
    }
  });
}

// search term, badges, truncation

const searchTerm = (new URL(window.location.href).searchParams.get('search') || '')
  .trim()
  .toLowerCase();
// Reads ?search=... from the URL (set by the navbar), trimmed and lowercased. No Firebase here,
// but it's used to filter what Firestore returned.

let shown = 0; // Counts cards that matched the search

function renderBadges(container, items) {
  container.innerHTML = ''; // Clear old badges
  items
    .filter((item) => item.text)
    .forEach((item) => {
      // Skip empty values (e.g. no type)
      const badge = document.createElement('span');
      badge.className = `badge rounded-pill ${item.className}`; // Pill shape + the colour class given
      badge.textContent = item.text; // Safe text, not HTML
      container.appendChild(badge);
    });
}

function truncate(text, max = 100) {
  if (!text) return ''; // Missing text becomes ""
  return text.length <= max ? text : text.slice(0, max).trimEnd() + '...'; // Cut and add "..."
}

// tag filter buttons

const activeFilters = new Set(); // Tags the user has switched on
const allTags = new Set(); // Every tag found on the cards (Image, AI, ...)

function applyFilters() {
  let visible = 0;
  document.querySelectorAll('#tips-go-here > [data-tags]').forEach((col) => {
    const tags = JSON.parse(col.dataset.tags); // This card's tags, saved as JSON on the element
    const show = activeFilters.size === 0 || tags.some((t) => activeFilters.has(t));
    // Show if no filter is on, or the card has at least one selected tag
    col.classList.toggle('d-none', !show); // Hide or show the card
    if (show) visible++;
  });
  document.getElementById('no-filter-results').classList.toggle('d-none', visible > 0);
  // Show "No tips match" only when nothing is visible
  document.querySelectorAll('#filter-buttons button').forEach((btn) => {
    const isAll = btn.dataset.tag === '';
    const on = isAll ? activeFilters.size === 0 : activeFilters.has(btn.dataset.tag);
    btn.classList.toggle('btn-secondary', on); // Solid grey when selected
    btn.classList.toggle('btn-outline-secondary', !on); // Outline otherwise
  });
}

function buildFilterButtons() {
  const bar = document.getElementById('filter-buttons');
  bar.innerHTML = '';
  if (allTags.size === 0) return; // No tags, no buttons

  const makeButton = (label, tag) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm btn-outline-secondary';
    btn.textContent = label;
    btn.dataset.tag = tag; // Remembers which tag this button controls
    btn.addEventListener('click', () => {
      if (tag === '') {
        activeFilters.clear(); // "All" clears every filter
      } else if (activeFilters.has(tag)) {
        activeFilters.delete(tag); // Click again to deselect
      } else {
        activeFilters.add(tag); // Select it
      }
      applyFilters();
    });
    bar.appendChild(btn);
  };

  makeButton('All', ''); // The reset button
  [...allTags].sort().forEach((tag) => makeButton(tag, tag)); // One button per tag, A to Z
  applyFilters(); // Set the initial button styles
}

// drawing tip cards

async function displayCardsDynamically() {
  const cardTemplate = document.getElementById('tipCardTemplate'); // HTML blueprint for one card
  const container = document.getElementById('tips-go-here'); // Where cards go

  try {
    const querySnapshot = await getDocs(collection(db, 'tips'));
    // ** (read) downloads every document in "tips" in one request. Your rules must allow this
    // (read: if request.auth != null). If they don't, the catch below shows
    // "Missing or insufficient permissions".

    if (querySnapshot.empty) {
      // ** No documents at all
      container.innerHTML = `<p class="text-muted">No tips yet. Add the first one!</p>`;
      return;
    }

    querySnapshot.forEach((tipDoc) => {
      // Loop over each tip document
      const tip = tipDoc.data(); // ** The document's fields as an object
      if (searchTerm) {
        const haystack =
          `${tip.name || ''} ${tip.details || ''} ${tip.category || ''} ${tip.type || ''}`.toLowerCase();
        if (!haystack.includes(searchTerm)) return; // Skip tips that don't match the search
      }
      shown++; // One more matching card
      const newcard = cardTemplate.content.cloneNode(true); // Copy the template

      newcard.querySelector('.card-title').textContent = tip.name; // Title from Firestore
      newcard.querySelector('.card-text').textContent = truncate(tip.details || '', 100);
      // Description from Firestore, cut to 100 characters
      renderBadges(newcard.querySelector('.card-badges'), [
        { text: tip.category, className: 'text-bg-info' }, // Category pill from Firestore
        { text: tip.type, className: 'text-bg-secondary' }, // Type pill from Firestore
      ]);

      const cardImage = newcard.querySelector('.card-image');
      if (tip.image) {
        cardImage.src = tip.image; // Uploaded photo, stored in the Firestore document as base64 text
      } else if (tip.code) {
        cardImage.src = `./images/${tip.code}.jpg`; // Seeded tips: a file in your images folder
      } else {
        cardImage.src = './images/default.jpg'; // No image info: placeholder
      }

      newcard.querySelector('.read-more').href = `eachTip.html?docID=${tipDoc.id}`;
      // ** tipDoc.id is the Firestore document ID. It goes in the URL so eachTip.js knows which tip to load.

      const viewEl = newcard.querySelector('.view-count');
      if (viewEl) viewEl.textContent = tip.views || 0; // The views counter, if the template has one

      setupHeart(newcard, tipDoc.id); // Wire up the heart for this tip's ID

      const cardColumn = newcard.firstElementChild; // Outer column. Must be grabbed BEFORE appending
      const tags = [tip.category, tip.type].filter(Boolean); // This card's tags
      cardColumn.dataset.tags = JSON.stringify(tags); // Store them on the element for filtering
      tags.forEach((t) => allTags.add(t)); // Collect for the filter buttons

      setupDelete(newcard, cardColumn, tipDoc.id, tip); // Delete button (owner only)

      container.appendChild(newcard); // Put the finished card on the page
    });
    buildFilterButtons(); // Build buttons once all tags are known
    if (searchTerm && shown === 0) {
      container.innerHTML = `<p class="text-muted">No tips found for "${searchTerm.replace(/</g, '&lt;')}".</p>`;
      // The replace turns "<" into "&lt;" so a crafted URL can't inject HTML
    }
  } catch (error) {
    console.error('Error getting documents: ', error);
    container.innerHTML = `<p class="text-danger">Error: ${error.message}</p>`;
    // ** Firestore errors (permission-denied, network) end up here and are shown on the page
  }
}

// login check & startup

onAuthReady(async function (user) {
  // ** Runs when Firebase Auth reports the login state (and again on login or logout)
  if (!user) {
    location.href = 'index.html'; // Not logged in: back to the login page
    return;
  }
  currentUser = user; // ** Save the Auth user (uid, displayName, email)
  let displayName = user.displayName || user.email; // Fallback name from Auth

  try {
    const userDoc = await getDoc(doc(db, 'users', user.uid));
    // ** (read) fetches users/{uid}, which holds your name, photo and favourites array
    const data = userDoc.data() || {}; // Its fields, or {} if the document doesn't exist
    favourites = data.favourites || []; // ** Favourite tip IDs, used to fill the hearts
    if (data.name) displayName = data.name; // Prefer the name saved on the profile page
  } catch (error) {
    console.error('Could not load user data:', error);
    favourites = []; // Carry on with no favourites if the read failed
  }

  showName(displayName); // Show the greeting
  displayCardsDynamically(); // Draw the cards (needs favourites and currentUser first)
});
