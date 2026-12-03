(() => {
  const buttons = Array.from(document.querySelectorAll(".like-button[data-comment-id]"));
  const status = document.getElementById("like-status");
  const showStatus = message => {
    if (status) status.textContent = message;
  };

  if (!buttons.length) return;
  if (typeof firebase === "undefined" || !window.FIREBASE_CONFIG) {
    showStatus("Meeldimisi ei saa laadida: Firebase pole seadistatud.");
    return;
  }

  let db;
  try {
    if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
    db = firebase.firestore();
  } catch (error) {
    console.error("Firebase'i käivitamine ebaõnnestus.", error);
    showStatus("Meeldimiste ühendamine ebaõnnestus.");
    return;
  }

  buttons.forEach(button => {
    const commentId = button.dataset.commentId;
    const countElement = button.querySelector("[data-like-count]");
    const initialCount = Number(countElement && countElement.dataset.baseCount);

    if (!commentId || !countElement || !Number.isSafeInteger(initialCount) || initialCount < 0) {
      button.disabled = true;
      console.error("Kommentaari meeldimise seadistus on vigane.", button);
      showStatus("Mõne kommentaari meeldimist ei saa käivitada.");
      return;
    }

    const likeRef = db.collection("commentLikes").doc(commentId);

    likeRef.onSnapshot(snapshot => {
      if (!snapshot.exists) return;
      const count = snapshot.get("count");
      if (!Number.isSafeInteger(count) || count < 0) {
        console.error("Firestore'is on vigane meeldimiste arv.", commentId);
        showStatus("Meeldimiste arv on vigane ega saanud laadida.");
        return;
      }
      countElement.textContent = String(count);
    }, error => {
      console.error("Meeldimiste laadimine ebaõnnestus.", error);
      showStatus("Meeldimiste laadimine ebaõnnestus. Kontrolli Firebase'i ühendust ja õigusi.");
    });

    button.addEventListener("click", async () => {
      button.disabled = true;
      showStatus("Meeldimist salvestatakse…");

      try {
        await db.runTransaction(async transaction => {
          const snapshot = await transaction.get(likeRef);
          const currentCount = snapshot.exists ? snapshot.get("count") : initialCount;
          if (!Number.isSafeInteger(currentCount) || currentCount < 0) {
            throw new Error("Firestore'is on vigane meeldimiste arv.");
          }
          transaction.set(likeRef, {
            count: currentCount + 1,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          });
        });
        showStatus("Meeldimine salvestatud.");
      } catch (error) {
        console.error("Meeldimise salvestamine ebaõnnestus.", error);
        showStatus("Meeldimist ei saanud salvestada. Kontrolli Firebase'i ühendust ja õigusi.");
      } finally {
        button.disabled = false;
      }
    });
  });
})();
