// Import Firebase authentication tools
import { logoutUser } from '/src/authentication.js'; // ** Our function to log out the user
import { onAuthReady } from '/src/authentication.js'; // Our function to get authenticated user

// class & constructor

class SiteNavbar extends HTMLElement {
  // Defines a custom HTML element, so <site-navbar></site-navbar> can be used on every page.

  constructor() {
    super(); // Required first line: sets up the base HTMLElement
    this.renderNavbar(); // Draws the navbar HTML into the element
    this.renderAuthControls(); // 🔥 Fills the Log in / Log out area based on Firebase login state
    this.setupSearch(); // Connects the search form
  }

  // search

  setupSearch() {
    const form = this.querySelector('#navSearch');
    // Finds the search form inside this navbar

    const input = form.querySelector('input');
    // Finds the text box inside that form

    input.value = new URLSearchParams(window.location.search).get('search') || '';
    // Refills the box with ?search=... from the URL (empty if none), so the word stays after a page load

    form.addEventListener('submit', (event) => {
      // When Enter or the 🔍 button is pressed...
      event.preventDefault(); // ...stop the normal page reload
      const term = input.value.trim(); // Typed text, spaces trimmed
      location.href = term
        ? `/main.html?search=${encodeURIComponent(term)}` // Go to main.html with the word in the URL
        : '/main.html'; // Empty search: go to main.html with no filter
    });
  }

  // navbar HTML

  renderNavbar() {
    this.innerHTML =
      // everything in backtick written into the element
      `
            <!-- Navbar: single source of truth -->
            <!-- bootstrap navbar: expands at the large breakpoint -->
            <nav class="navbar navbar-expand-lg bg-primary">

            <!-- full-width wrapper -->
                <div class="container-fluid"> <!-- full-width wrapper -->

                <!-- Logo and site name, linking to the tips page -->
                    <a class="navbar-brand" href="/main.html">
                        <img src="https://cdn-icons-png.flaticon.com/512/4078/4078029.png" height="36">
                        Faux or No
                    </a> 

                    <!-- hamburger button on phones. Bootstrap JS opens and closes the section with matching id -->
                    <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarSupportedContent"
                        aria-controls="navbarSupportedContent" aria-expanded="false" aria-label="Toggle navigation">
                        <span class="navbar-toggler-icon"></span>
                    </button>

                    <!-- collapses into the hamburger menu on small screens -->
                    <div class="collapse navbar-collapse" id="navbarSupportedContent">

                    <!-- three page links. me-auto pushes everything after the list to the right -->
                        <ul class="navbar-nav me-auto">
                            <li class="nav-item">
                                <a class="nav-link" href="/main.html">Home</a>
                            </li>
                            <li class="nav-item">
                                <a class="nav-link" href="/addTip.html">Add a Tip</a>
                            </li>
                            <li class="nav-item">
                                <a class="nav-link" href="/profile.html">Profile</a>
                            </li>
                        </ul>

                        <!-- row holding the search form and the login/logout area -->
                        <div class="d-flex align-items-center gap-2 ms-lg-2" id="rightControls">

                        <!-- search form. setupSearch() looks for id="navSearch", and button submits it -->
                            <form class="d-flex align-items-center gap-2 my-2 my-lg-0" id="navSearch" role="search">
                                <input class="form-control bg-light" type="search" placeholder="Search" aria-label="Search">
                                <button class="btn btn-outline-light" type="submit">🔍︎</button>
                            </form>

                            <!-- ** empty box. renderAuthControls() fills it with Log in or Log out depending on Firebase's answer -->
                            <div id="authControls" class="auth-controls d-flex align-items-center gap-2 my-2 my-lg-0">
                                <!-- populated by JS -->
                            </div>
                        </div>

                    </div>
                </div>
            </nav>
        `;
  }

  // login & logout button

  /**
   * Displays Log in or Log out button in the navbar based on Firebase authentication status.
   * Updates automatically when the user's login status changes.
   * Uses callbacks to detect auth changes and handle the Log out button click.
   */
  renderAuthControls() {
    const authControls = this.querySelector('#authControls');
    // Finds the empty box described above

    authControls.innerHTML = `<div class="btn btn-outline-light" style="visibility: hidden; min-width: 80px;">Log out</div>`;
    // Invisible placeholder that reserves the button's space, so the navbar doesn't jump while
    // Firebase is still working out whether anyone is logged in.

    onAuthReady(function (user) {
      // ** Runs once Firebase Auth reports the login state. user is the logged-in user or null.
      // (If your helper wraps Firebase's listener, this also re-runs when someone logs in or out.)

      if (user) {
        // ** Firebase says someone is logged in
        authControls.innerHTML = `<button class="btn btn-outline-light" id="signOutBtn" type="button" style="min-width: 80px;">[➜ Log out</button>`;
        // Replaces the placeholder with a real Log out button

        const signOutBtn = authControls.querySelector('#signOutBtn');
        // Finds the button just created

        signOutBtn.addEventListener('click', logoutUser);
        // ** On click, run logoutUser, which signs the user out of Firebase Auth.
        // It is passed without () so it runs on click, not immediately.
      } else {
        // ** Firebase says nobody is logged in
        authControls.innerHTML = `<a class="btn btn-outline-light" id="loginBtn" href="/login.html" style="min-width: 80px;">Log in</a>`;
        // Shows a plain link to the login page (no Firebase call here)
      }
    });
  }
}

customElements.define('site-navbar', SiteNavbar);
// Registers the class as the <site-navbar> tag. The name must contain a hyphen.
