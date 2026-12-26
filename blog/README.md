# Adding a weekly blog post

Brightwell Studio publishes static posts under `/blog/`. GitHub Pages serves each folder as a clean URL.

## Pattern

1. Choose a short slug, for example `weekly-notes-2027-01-02`.
2. Create the post folder and page:

```text
blog/weekly-notes-2027-01-02/index.html
assets/blog/weekly-notes-2027-01-02.jpg
```

3. Copy `blog/building-practical-software-for-small-businesses-and-everyday-life/index.html` into the new folder.
4. Update the new page’s title, description, canonical URL, featured image, date, read time, and article body.
5. Keep the same header, footer, back link (`← Blog`), and `BLOG` eyebrow.
6. On `blog/index.html`:
   - Move the previous featured post into `.post-grid` as a `.post-card`.
   - Put the new post in `.featured-post` at the top.
   - Include the date, read time, excerpt, and thumbnail on every card.

## Featured post card

```html
<article class="featured-post">
  <a href="weekly-notes-2027-01-02/">
    <img class="featured-image" src="../assets/blog/weekly-notes-2027-01-02.jpg" width="1920" height="1080" alt="Featured image for the post title.">
  </a>
  <div>
    <p class="journal-meta">Latest post · January 2, 2027 · Justin DeGraw · Brightwell Studio, LLC · 4 min read</p>
    <h2><a href="weekly-notes-2027-01-02/">Post title</a></h2>
    <p>Short excerpt.</p>
    <a class="button secondary" href="weekly-notes-2027-01-02/">Read the full post</a>
  </div>
</article>
```

## Archive card

```html
<article class="post-card">
  <a href="weekly-notes-2027-01-02/">
    <img src="../assets/blog/weekly-notes-2027-01-02.jpg" width="1920" height="1080" alt="">
  </a>
  <div class="post-card-body">
    <p class="journal-meta">January 2, 2027 · 4 min read</p>
    <h3><a href="weekly-notes-2027-01-02/">Post title</a></h3>
    <p>Short excerpt.</p>
  </div>
</article>
```

Keep claims factual. Do not invent customer counts, testimonials, launch dates, or product availability.
