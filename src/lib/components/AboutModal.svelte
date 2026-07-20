<script>
  // iconmakeit About modal — what it is, who made it. Same dialog style as the
  // Contributor modal (shared Modal shell).
  import Modal from "./Modal.svelte";
  export let open = false;
</script>

<Modal {open} labelledby="about-title" on:close>
  <div class="mark" aria-hidden="true">🎨</div>
  <h2 id="about-title" class="title">iconmakeit</h2>
  <p class="body">
    Make a little guy, ship a whole icon set. Draw it, drop it, or start from a
    shape — then dress it up and export every size you need.
  </p>
  <p class="body">
    Part of the <strong>SoftStack</strong> family. No accounts, no tracking,
    no nonsense.
  </p>
  <p class="made">Made with 💜 in Melbourne</p>
</Modal>

<style>
  .mark {
    font-size: 2rem;
  }
  .title {
    margin: 0.3rem 0 0.6rem;
    font-size: 1.7rem;
    font-weight: 900;
    color: var(--color-ink, #2b2440);
  }
  .body {
    margin: 0 0 0.7rem;
    font-size: 0.9rem;
    line-height: 1.55;
    color: var(--color-ink-muted, #6a6080);
  }
  .body strong {
    color: var(--color-purple, #7c5cdb);
  }
  .made {
    margin: 0.8rem 0 0;
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--color-ink-faint, #9a90ad);
  }
</style>
