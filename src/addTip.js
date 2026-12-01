import { db } from './firebaseConfig.js';
// ** db is your connection to Firestore, set up in firebaseConfig.js. Every database write goes through it.
import { onAuthReady } from './authentication.js';
// ** Your helper that runs a callback once Firebase Auth knows who is logged in (a user or null).
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
// ** collection: points at a whole collection (here "tips")
// ** addDoc: creates a new document with an auto-generated ID
// ** serverTimestamp: a placeholder that Firebase's server replaces with the real time

// know who is logged in
let currentUser = null;
// Holds the logged-in Firebase user. It's null until Firebase Auth reports back.

onAuthReady(function (user) {
  // ** Runs when Firebase Auth reports the login state. user is the logged-in user, or null.
  if (!user) {
    location.href = 'index.html'; // Not logged in: send them to the login page
    return; // Stop here
  }
  currentUser = user;
  // ** Save the Auth user. This gives us user.uid, user.displayName and user.email,
  // which saveTip stores on the tip so it records who owns it.
});

// resizing the photo

function resizeImage(file, maxSize = 600) {
  // Shrinks a photo so its longest side is at most 600px and returns it as base64 text.
  // This matters for Firebase: the photo is stored INSIDE the Firestore document, and a
  // document can't exceed 1 MB. A raw phone photo would be rejected.
  return new Promise(function (resolve, reject) {
    // Promise lets the caller `await` the result
    const img = new Image(); // An invisible <img> used to decode the file
    img.onload = function () {
      // Runs once the photo has loaded
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      // Shrink factor so the longest side is 600px. The 1 means small photos are never enlarged.
      const canvas = document.createElement('canvas'); // An off-screen drawing surface
      canvas.width = img.width * scale; // Scaled width
      canvas.height = img.height * scale; // Scaled height
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      // Draws the photo onto the canvas at the smaller size
      resolve(canvas.toDataURL('image/jpeg', 0.7));
      // Converts the canvas to a JPEG at 70% quality as a long text string
      // ("data:image/jpeg;base64,..."). That string is what gets saved to Firestore.
    };
    img.onerror = reject; // If the file isn't a readable image, the Promise fails
    img.src = URL.createObjectURL(file); // Gives the invisible <img> a temporary link to the chosen file, which starts loading
  });
}

// saving the tip

async function saveTip(event) {
  event.preventDefault();
  // Stops the browser's default form submit, which would reload the page and cancel the save

  const categorySelect = document.getElementById('categoryInput');
  // Leftover: this variable is never used now (category is read from 'categoryFilter' below).
  // It's also the old id, so see the bug section.

  const newTip = {
    // ** This object becomes the Firestore document. Each key is a field name.
    name: document.getElementById('tipNameInput').value, // Tip title typed by the user
    category: document.getElementById('categoryFilter').value, // Chosen category (Image, Video...)
    type: document.getElementById('typeFilter').value, // Chosen type (AI, Cybersecurity...)
    details: document.getElementById('detailsInput').value, // The description text
    owner: currentUser.uid,
    // ** The Auth ID of the creator. Your delete button in main.js and your Firestore
    // rules both compare this against the logged-in user, so only the owner can delete it.
    ownerName: currentUser.displayName || currentUser.email,
    // The creator's name (or email if no name) saved as a snapshot, shown as "Posted by ..."
    last_updated: serverTimestamp(),
    // ** Firebase's server fills in the real time, so it doesn't depend on the user's clock
  };

  const file = document.getElementById('imageInput').files[0];
  // The chosen photo file, or undefined if none was chosen

  newTip.image = file ? await resizeImage(file) : '';
  // Adds an "image" field: the resized base64 text if there's a photo, otherwise an empty string.
  // `await` waits for resizing to finish before saving.

  try {
    await addDoc(collection(db, 'tips'), newTip);
    // ** (write) creates a new document with an auto-generated ID in the "tips" collection.
    // ** Your Firestore rules run here. The create rule checks owner == the logged-in user's uid,
    // ** and the write fails with permission-denied if that doesn't match.
    // Note: a new tip has no "views" field. The first visit to its page creates it via increment().
    location.href = 'main.html';
    // Only reached if the write succeeded: goes to the tips page to see the new card
  } catch (error) {
    alert(`Error saving tip:\n${error.code || ''}\n${error.message || error}`);
    // ** If Firebase rejected the write (rules, network, document too large), show its error code and message
  }
}

document.getElementById('addTipForm').addEventListener('submit', saveTip);
// Connects the form's submit event to saveTip

// photo preview

function showPreview(event) {
  const file = event.target.files[0]; // The file just chosen (or undefined)
  const preview = document.getElementById('imagePreview'); // The hidden <img> under the file picker
  if (file) {
    preview.src = URL.createObjectURL(file); // Temporary local link so the browser can show it
    preview.classList.remove('d-none'); // Unhide the preview
  }
}

document.getElementById('imageInput').addEventListener('change', showPreview);
// When a file is picked, run showPreview. This is local only: nothing is uploaded to Firebase yet.
