// Login to https://suno.com/me
// This script will automatically navigate through the pages of your songs,
// collect the data from each page, and then format it for download.
// 1. Open the browser's developer console (F12).
// 2. Paste this entire script into the console and press Enter.
// 3. Wait for the script to finish navigating and collecting data.
// 4. The data will be copied to your clipboard.
// 5. Paste the data into a new file and save it as "songs.csv".

(async () => {
  console.log("Starting script to get all Suno songs...");

  const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
  let allSongs = [];

  const scrapeCurrentPage = () => {
    try {
      const songsOnPage = [
        ...$('[role="grid"]')[
          Object.keys($('[role="grid"]')).filter((x) =>
            x.startsWith("__reactProps")
          )[0]
        ].children[0].props.values[0][1].collection,
      ]
        .filter((x) => x.value.audio_url)
        .map((x) => {
          const title = x.value.title.trim() || x.value.id;
          const hash = x.value.id.slice(0, 5);
          const uuid = x.value.id;
          const formattedTitle = `${title
            .toLowerCase()
            .replace(/\s+/g, "-")}-id-${hash}`;

          const songElement = document.querySelector(
            `[data-clip-id="${x.value.id}"]`
          );
          let description = "No description available";
          if (songElement) {
            const descriptionSpan = Array.from(
              songElement.querySelectorAll("span[title]")
            ).find((span) => span.textContent.trim().length > 50);
            if (descriptionSpan) {
              description = descriptionSpan.getAttribute("title").trim();
            }
          }

          const fullDescription = `Original filename: ${uuid}.mp3\n\nPrompt:\n${description}`;

          return `${formattedTitle}.mp3,${
            x.value.audio_url
          },"${fullDescription.replace(/\n$/, "")}"`;
        });

      // Add only new songs to the list
      songsOnPage.forEach(song => {
        if (!allSongs.includes(song)) {
          allSongs.push(song);
        }
      });

    } catch (error) {
      console.error("Could not extract song data on this page.", error);
    }
  };

  while (true) {
    scrapeCurrentPage();

    const nextButton = Array.from(document.querySelectorAll('button[aria-label=""]')).find(
      (btn) => !btn.disabled && btn.querySelector('svg path[d^="M9 7.343"]')
    );

    if (nextButton) {
      console.log("Navigating to the next page...");
      nextButton.click();
      await sleep(2500); // Wait for the next page to load
    } else {
      console.log("No more pages to navigate.");
      break;
    }
  }

  if (allSongs.length === 0) {
    console.error("No songs found. The script might be broken due to a website update.");
    alert("Could not find any songs. Make sure you are logged in and on the /me page.");
    return;
  }

  const csvContent = [
    "song_name,song_url,song_prompt",
    ...allSongs
  ].join("\n").trim();

  copy(csvContent);

  console.log(`Success! ${allSongs.length} songs have been copied to your clipboard.`);
  alert(`Success! ${allSongs.length} songs have been copied to your clipboard.\n\nNow, paste the content into a file named 'songs.csv'.`);
})();
