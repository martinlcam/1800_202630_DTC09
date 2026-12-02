import { db } from './firebaseConfig.js';
// db is connection to Firestore database. Read and write below goes through it

import { doc, getDoc, updateDoc, increment, deleteDoc } from 'firebase/firestore';
// doc: point at one document by path (collection + ID), without reading it yet
// getDoc: reads the one document
// updateDoc: changes specific fields of an existing document
// increment: tells server to add to a number itself
// deleteDoc: deletes one document

import { onAuthReady } from './authentication.js';
// Your helper around Firebase Auth. It runs a callback

import {
  collection, // points at a whole collection
  addDoc, // creates a document with auto-generated ID
  getDocs, // reads many documents (results of a query)
  serverTimestamp, // placeholder that Firebase's server replaces with the real time
  query, // builds a filtered request
  where, // one filter condition (i.e. tipId == this tip)
  setDoc, // creates or overwrites a document at an ID
  arrayUnion, // adds a value to an array field, skips duplicates
  arrayRemove, // removes a value from an array field
} from 'firebase/firestore';

// **page state and login**

let currentUser = null; // holds logged-in Firebase user. null until auth reports back.
let myRating = 0; // user's star rating for tip

onAuthReady(function (user) {
  // ** runs when Firebase Auth reports login state. user is in logged-in user or null
  if (!user) {
    location.href = 'index.html'; // send user to index page when not logged in
  } else {
    currentUser = user; // ** save Auth user (user.uid, displayName, email)
    setupFavButton(user); // start the heart btn (reads/writers user/{uid})
    setupRating(); // start the star rating (reads/writes rating)
    displayComments(); // load comments (reads reviews and votes)
  }
});

const params = new URL(window.location.href).searchParams; // reads query string of current URL
const tipId = params.get('docID'); // tip's Firestore doc ID. queries below use it

// **favourite button**

async function setupFavButton(user) {
  const heart = document.getElementById('fav-Btn'); // find the heart icon in the HTML
  if (!heart || !tipId) return; // stop if the icon or the tip ID is missing

  const userRef = doc(db, 'users', user.uid);
  // ** reference to this user's document: users/{their uid}. Nothing is read yet.

  try {
    const snap = await getDoc(userRef);
    // ** (read) fetches the user's document from Firestore

    const favourites = snap.data()?.favourites || [];
    // the favourites array (list of tip IDs) from that document, or [] if it doesn't exist yet

    if (favourites.includes(tipId)) {
      heart.classList.replace('bi-heart', 'bi-heart-fill'); // already a favourite: fill the heart
    }
  } catch (error) {
    console.error('Could not load favourites:', error); // log failures (e.g. permission denied)
  }

  heart.addEventListener('click', async function () {
    const isFav = heart.classList.contains('bi-heart-fill'); // is the heart filled when clicked
    try {
      await setDoc(
        userRef,
        { favourites: isFav ? arrayRemove(tipId) : arrayUnion(tipId) },
        { merge: true }
      );
      // ** (write) filled -> remove this tip's ID from users/{uid}.favourites; empty -> add it
      // ** merge: true updates only "favourites" and keeps other fields (name, photoURL...).
      // ** It also creates the user document if it doesn't exist.

      if (isFav) {
        heart.classList.replace('bi-heart-fill', 'bi-heart'); // Show empty heart (after the write succeeded)
      } else {
        heart.classList.replace('bi-heart', 'bi-heart-fill'); // Show filled heart
      }
    } catch (error) {
      console.error('Error toggling favourite', error); // Icon is left unchanged if the write failed
    }
  });
}

// **star ratings**

function renderStarRow(container, value) {
  // draws the read-only average stars. no Firebase here; it only draws a number.
  container.innerHTML = ''; // clear old stars
  for (let i = 1; i <= 5; i++) {
    // one pass per star position
    const star = document.createElement('i'); // create an icon element
    let icon = 'bi-star'; // default: empty star
    if (value >= i)
      icon = 'bi-star-fill'; // average reaches this star: full
    else if (value >= i - 0.5) icon = 'bi-star-half'; // Within half a star: half
    star.className = `bi ${icon}`; // Apply the Bootstrap icon class
    star.style.color = 'gold'; // gold colour
    star.style.fontSize = '1.25rem'; // size
    container.appendChild(star); // add to the page
  }
}

function paintRateStars(n) {
  // fills the first n clickable stars and empties the rest (no Firebase)

  document.querySelectorAll('#rateStars i').forEach((star, index) => {
    const filled = index < n; // checks if the star should be filled
    star.classList.toggle('bi-star-fill', filled); // add or remove the filled class
    star.classList.toggle('bi-star', !filled); // opposite for the empty class
  });
}

async function loadRatings() {
  try {
    const snap = await getDocs(query(collection(db, 'ratings'), where('tipId', '==', tipId)));
    // ** (read) all documents in the "ratings" collection whose tipId field equals this tip

    let total = 0; // running sum of ratings
    let count = 0; // number of ratings
    myRating = 0; // reset, then look for this user's own rating
    snap.forEach((ratingDoc) => {
      // Loop over each rating document

      const r = ratingDoc.data(); // ** The document's fields (tipId, userID, rating, timestamp)
      total += r.rating; // Add to sum
      count++; // Count it

      if (currentUser && r.userID === currentUser.uid) myRating = r.rating;
      // The document's userID matches the logged-in user: this is their own rating
    });

    const average = count ? total / count : 0; // Average (0 if no ratings)
    renderStarRow(document.getElementById('avgStars'), average); // Draw the average stars
    document.getElementById('avgText').textContent = count
      ? `${average.toFixed(1)} (${count} ${count === 1 ? 'rating' : 'ratings'})`
      : 'No ratings yet'; // Text like "4.3 (7 ratings)"
    paintRateStars(myRating); // Fill the clickable stars to show this user's rating
  } catch (error) {
    console.error('Could not load ratings:', error);
  }
}

async function setupRating() {
  const box = document.getElementById('rateStars'); // Container for the 5 clickable stars
  if (!box || !tipId) return;

  for (let value = 1; value <= 5; value++) {
    // Build stars worth 1 to 5

    const star = document.createElement('i');
    star.className = 'bi bi-star'; // Start empty
    star.setAttribute('role', 'button'); // Accessibility: acts like a button
    star.title = `${value} star${value > 1 ? 's' : ''}`; // Hover tooltip
    star.style.color = 'gold';
    star.style.fontSize = '1.5rem';
    star.style.cursor = 'pointer';

    star.addEventListener('mouseenter', () => paintRateStars(value)); // Hover preview

    star.addEventListener('click', async () => {
      // Clicking a star

      const ratingRef = doc(db, 'ratings', `${tipId}_${currentUser.uid}`);
      // ** Reference to ONE document with a fixed ID "<tipId>_<uid>". This is what limits
      // ** each user to one rating per tip: rating again overwrites the same document.

      try {
        if (value === myRating) {
          await deleteDoc(ratingRef);
          // ** (delete) clicking your current rating again removes your rating document

        } else {
          await setDoc(ratingRef, {
            tipId: tipId, // Which tip
            userID: currentUser.uid, // Who rated (your security rules check this)
            rating: value, // 1 to 5
            timestamp: serverTimestamp(), // ** Server fills in the time
          });

          // ** (write) creates or overwrites that user's rating document
        }
        await loadRatings(); // Re-read from Firestore so average and count are fresh
      } catch (error) {
        console.error('Error saving rating:', error);
        alert('Could not save your rating.');
      }
    });
    box.appendChild(star); // Add the star to the page
  }
  box.addEventListener('mouseleave', () => paintRateStars(myRating)); // Leaving: undo hover preview
  await loadRatings(); // Initial load of ratings
}

// **displaying tip**

// Fetch the tip and display its name and image
function renderBadges(container, items) {

  // Draws coloured tag pills like [Image] [AI] (no Firebase)
  container.innerHTML = '';
  items
    .filter((item) => item.text) // Skip empty values (e.g. a tip with no type)
    .forEach((item) => {
      const badge = document.createElement('span');
      badge.className = `badge rounded-pill ${item.className}`; // Pill + the colour class passed in
      badge.textContent = item.text; // textContent (not innerHTML) so stored text can't inject HTML
      container.appendChild(badge);
    });
}

async function displayTipInfo() {
  try {
    const tipRef = doc(db, 'tips', tipId);
    // ** Reference to the document tips/{tipId}

    const tipSnap = await getDoc(tipRef);
    // ** (read) fetch that tip from Firestore

    if (tipSnap.exists()) {
      // ** check if document exist
      const tip = tipSnap.data(); // ** Its fields as a plain object

      document.getElementById('tipName').textContent = tip.name; // Title

      const postedBy = document.getElementById('postedBy');
      if (tip.ownerName) {
        // Only tips made through the form have ownerName
        postedBy.textContent = `Posted by ${tip.ownerName}`;
        postedBy.classList.remove('d-none'); // Unhide the line
      }

      renderBadges(document.getElementById('tipBadges'), [
        { text: tip.category, className: 'text-bg-info' }, // Category pill
        { text: tip.type, className: 'text-bg-secondary' }, // Type pill
      ]);
      document.getElementById('tipDetails').textContent = tip.details; // Body text

      const img = document.getElementById('tipImage');
      if (tip.image) {
        img.src = tip.image; // Uploaded photo, stored in Firestore as base64 text
      } else if (tip.code) {
        img.src = `./images/${tip.code}.jpg`; // Default tips: a file in your images folder
      } else {
        img.src = './images/default.jpg'; // No image info: placeholder
      }
      img.alt = `${tip.name} image`; // Alt text

      await updateDoc(tipRef, { views: increment(1) });
      // ** (write) the server adds 1 to tips/{tipId}.views. Your rules only allow "views" to change here.

      document.getElementById('viewCount').textContent = (tip.views || 0) + 1;
      // Shows the old count + 1 locally (no second read)

    } else {
      document.getElementById('tipName').textContent = 'Tip not found.'; // No such document
    }
  } catch (error) {
    console.error('Error loading tip:', error);
    document.getElementById('tipName').textContent = 'Error loading tip.'; // e.g. permission denied
  }
}

displayTipInfo();
// Runs immediately on page load (not inside onAuthReady)

// **helpers & vote loading**

function timeValue(data) {
  return data.timestamp ? data.timestamp.toMillis() : Date.now();
  // ** Firestore returns timestamps as Timestamp objects; toMillis() makes a sortable number
  // A just-posted item has no server time yet, so it falls back to "now"
}

const MAX_INDENT = 8;
// After 8 reply levels, stop indenting so deep threads don't run off the screen

let voteState = {};
// In-memory copy of the vote tallies: { commentId: { likes, dislikes, mine } }

async function loadVotes() {
  voteState = {}; // Start fresh
  try {
    const snap = await getDocs(query(collection(db, 'votes'), where('tipId', '==', tipId)));
    // ** (read) every document in "votes" belonging to this tip, in ONE query

    snap.forEach((d) => {
      const v = d.data(); // ** One vote: { commentID, userID, value, tipId }
      if (!voteState[v.commentID]) voteState[v.commentID] = { likes: 0, dislikes: 0, mine: 0 };
      const s = voteState[v.commentID]; // Tally for the comment this vote belongs to
      if (v.value === 1) s.likes++; // value 1 = like
      if (v.value === -1) s.dislikes++; // value -1 = dislike
      if (currentUser && v.userID === currentUser.uid) s.mine = v.value; // This is my own vote
    });
  } catch (error) {
    console.error('Could not load votes:', error);
  }
}

// ** like & dislike buttons

function setupVotes(node, commentId) {
  if (!voteState[commentId]) voteState[commentId] = { likes: 0, dislikes: 0, mine: 0 }; // No votes yet: zeros
  const s = voteState[commentId]; // This comment's tally

  const likeBtn = node.querySelector('.like-btn'); // Buttons inside this comment's HTML
  const dislikeBtn = node.querySelector('.dislike-btn');

  function paint() {
    // Updates only THIS comment's buttons (so open reply forms aren't lost)
    likeBtn.querySelector('.like-count').textContent = s.likes; // Show like count
    dislikeBtn.querySelector('.dislike-count').textContent = s.dislikes; // Show dislike count
    const liked = s.mine === 1; // Did I like it?
    const disliked = s.mine === -1; // Did I dislike it?
    likeBtn.classList.toggle('btn-success', liked); // Solid green if I liked it...
    likeBtn.classList.toggle('btn-outline-success', !liked); // ...outline otherwise
    likeBtn.querySelector('i').className = liked
      ? 'bi bi-hand-thumbs-up-fill'
      : 'bi bi-hand-thumbs-up';
    dislikeBtn.classList.toggle('btn-danger', disliked);
    dislikeBtn.classList.toggle('btn-outline-danger', !disliked);
    dislikeBtn.querySelector('i').className = disliked
      ? 'bi bi-hand-thumbs-down-fill'
      : 'bi bi-hand-thumbs-down';
  }

  async function vote(value) {
    if (!currentUser) return; // Need a logged-in user
    const ref = doc(db, 'votes', `${commentId}_${currentUser.uid}`);
    // ** Reference to ONE vote document with ID "<commentId>_<uid>": one vote per user per comment
    const prev = s.mine; // My vote before this click
    try {
      if (prev === value) {
        await deleteDoc(ref); // ** (delete) same button again removes my vote
      } else {
        await setDoc(ref, {
          // ** (delete) create or overwrite my vote
          tipId: tipId, // Lets loadVotes fetch all votes for the tip
          commentID: commentId, // Which comment or reply
          userID: currentUser.uid, // Who (checked by your rules)
          value: value, // 1 or -1
          timestamp: serverTimestamp(), // **  Server time
        });
      }
      // Only after the write succeeded, update the numbers on screen:
      if (prev === 1) s.likes--; // Undo my old like
      if (prev === -1) s.dislikes--; // Undo my old dislike
      s.mine = prev === value ? 0 : value; // New state: cleared, or the new vote
      if (s.mine === 1) s.likes++; // Count the new like
      if (s.mine === -1) s.dislikes++; // Count the new dislike
      paint(); // Redraw this comment's buttons
    } catch (error) {
      console.error('Error saving vote:', error);
      alert('Could not save your vote.'); // Counts stay unchanged if the write failed
    }
  }

  likeBtn.addEventListener('click', () => vote(1)); // Like button sends +1
  dislikeBtn.addEventListener('click', () => vote(-1)); // Dislike button sends -1
  paint(); // Initial display
}

// comments & replies

async function displayComments() {
  const container = document.getElementById('comments-go-here'); // Where comments are drawn
  const template = document.getElementById('commentTemplate'); // HTML blueprint for one comment
  container.innerHTML = ''; // Clear the list before redrawing

  const q = query(collection(db, 'reviews'), where('tipDocID', '==', tipId));
  // ** (query) documents in "reviews" whose tipDocID equals this tip. Comments AND replies live here.

  try {
    const querySnapshot = await getDocs(q); // ** (read) run the query
    await loadVotes(); // ** (read) load vote tallies BEFORE drawing (see section 6)

    const roots = []; // Top-level comments
    const childrenByParent = {}; // Replies grouped by the comment/reply they answer
    querySnapshot.forEach((d) => {
      const item = { id: d.id, ref: d.ref, data: d.data() };
      // ** d.id = document ID, d.ref = reference to it (used later for deleting), d.data() = its fields
      const parent = item.data.parentID; // Replies have parentID; top-level comments don't
      if (parent) {
        if (!childrenByParent[parent]) childrenByParent[parent] = [];
        childrenByParent[parent].push(item); // File the reply under its parent
      } else {
        roots.push(item); // top-level comment, no parent
      }
    });

    if (roots.length === 0) {
      container.innerHTML = "<p class='text-muted'>No comments yet. Be the first!</p>";
      return; // Nothing to draw
    }

    function renderNode(item, depth) {
      // Builds one comment or reply, then calls itself for each of its replies
      const { id, ref, data } = item; // Unpack the item
      const node = template.content.cloneNode(true).firstElementChild; // Copy the template

      const titleEl = node.querySelector('.comment-title');
      if (data.title) {
        // Old reviews had a title field
        titleEl.textContent = data.title;
        titleEl.classList.remove('d-none');
      }

      const date = data.timestamp ? data.timestamp.toDate().toLocaleDateString() : 'just now';
      // ** toDate() converts the Firestore Timestamp to a JS Date. No timestamp yet = "just now".
      node.querySelector('.comment-meta').textContent = `${data.userName} · ${date}`; // "Name · date"
      node.querySelector('.comment-text').textContent = data.text; // The comment text
      node.querySelector('.comment-text').textContent = data.text; // (duplicate line; safe to delete one)
      setupVotes(node, id); // Wire like/dislike for this comment's ID

      const deleteBtn = node.querySelector('.delete-btn');
      if (currentUser && data.userID === currentUser.uid) {
        // I wrote it: show Delete
        deleteBtn.classList.remove('d-none');
        deleteBtn.addEventListener('click', async () => {
          if (confirm('Delete this?')) {
            await deleteDoc(ref); // ** (delete) this comment/reply document (rules enforce ownership)
            displayComments(); // Redraw the whole list
          }
        });
      }

      const replyBtn = node.querySelector('.reply-btn');
      const replyForm = node.querySelector('.reply-form');
      const replyInput = node.querySelector('.reply-input');
      replyBtn.addEventListener('click', () => {
        replyForm.classList.toggle('d-none'); // Show or hide the reply box
        if (!replyForm.classList.contains('d-none')) replyInput.focus(); // Focus it when shown
      });
      node.querySelector('.reply-cancel').addEventListener('click', () => {
        replyForm.reset(); // Clear the text
        replyForm.classList.add('d-none'); // Hide the box
      });
      replyForm.addEventListener('submit', (event) => {
        event.preventDefault(); // Stop a page reload
        submitReply(id, replyInput.value); // ** Save a reply whose parentID = this id
      });

      const children = (childrenByParent[id] || []).sort(
        (a, b) => timeValue(a.data) - timeValue(b.data) // Oldest first
      );
      if (children.length > 0) {
        const repliesBox = node.querySelector('.replies'); // Container for nested replies
        repliesBox.classList.remove('d-none'); // Show it
        if (depth >= MAX_INDENT) {
          repliesBox.classList.remove('ms-3', 'ps-3', 'border-start'); // Stop indenting past the limit
        }
        children.forEach((child) => repliesBox.appendChild(renderNode(child, depth + 1)));
        // Recursion: draw each reply the same way, one level deeper
      }
      return node; // Give the finished HTML back
    }

    roots.sort((a, b) => timeValue(b.data) - timeValue(a.data)); // Top-level comments: newest first
    roots.forEach((root) => container.appendChild(renderNode(root, 1))); // Draw each one
  } catch (error) {
    console.error('Error loading comments:', error);
  }
}

// posting comments and replies

async function submitComment(event) {
  event.preventDefault();                          // Stop the form reloading the page
  if (!currentUser) {
    alert('Still checking your login, try again.');
    return;                                        // No user yet, so no userID to save
  }

  const text = document.getElementById('commentText').value.trim();   // Typed text, spaces trimmed
  if (!text) return;                               // Ignore empty comments

  const newComment = {
    tipDocID: tipId,                               // Which tip it belongs to (what displayComments queries)
    userID: currentUser.uid,                       // ** Auth ID of the author (rules check it, delete uses it)
    userName: currentUser.displayName || currentUser.email,   // Name saved as a snapshot
    text: text,                                    // The comment
    timestamp: serverTimestamp(),                  // ** Server time
  };                                               // No parentID, so it's top-level

  try {
    await addDoc(collection(db, 'reviews'), newComment);
    // ** (write) adds a new document with an auto ID to "reviews"
    event.target.reset();                          // Clear the form
    displayComments();                             // Reload so the new comment appears
  } catch (error) {
    alert(`Error saving comment:\n${error.code || ''}\n${error.message || error}`);   // Shows e.g. permission-denied
  }
}

async function submitReply(parentId, rawText) {
  if (!currentUser) {
    alert('Still checking your login, try again.');
    return;
  }
  const text = rawText.trim();                     // Clean the typed text
  if (!text) return;                               // Ignore empty replies

  try {
    await addDoc(collection(db, 'reviews'), {
    // ** (write) replies go in the SAME "reviews" collection as comments
      tipDocID: tipId,                             // Same tip
      parentID: parentId,                          // ** The ID of the comment/reply being answered. This field is what makes it a reply and builds the chain.
      userID: currentUser.uid,                     // Author
      userName: currentUser.displayName || currentUser.email,
      text: text,
      timestamp: serverTimestamp(),
    });
    displayComments();                             // Redraw with the reply nested in place
  } catch (error) {
    alert(`Error saving reply:\n${error.code || ''}\n${error.message || error}`);
  }
}

document.getElementById('commentForm').addEventListener('submit', submitComment);
// Connects the comment form's submit event to submitComment
