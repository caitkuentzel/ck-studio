# CK Studio

A shared board for Cait and Clark. Post a note, up to four photos, or a link. Reply on the post and pin ideas you want to revisit. Both sign-ins show local time and weather in Sarasota, Tampa, and London. Under **Time & weather**, either person can choose a local city, including Port Charlotte. Their name appears next to that city on both dashboards.

The **Daily quote** card appears on the dashboard and Music board. Both people see the same original quote, which changes at midnight Eastern time.

The **Japanese word of the day** changes at the same time. The card shows the Japanese spelling, kana, romanization, and English meaning. Select **Play** for a recorded pronunciation. The Music board also features the R&S Records release of [Ken Ishii’s “Extra”](https://www.youtube.com/watch?v=ZmNU9s4Xqdk).

## Share a song

Open **Music board** and enter the song and artist. Add a streaming link or a note if you like. Without a link, **Look up song** opens a YouTube search using the song and artist. Use **To hear** to find tracks the other person sent you, then select **Mark listened** once you’ve heard one. The sender can see that you listened.

## Open the wireframe

On Cait’s Mac, open [the local CK Studio preview](http://127.0.0.1:4180/). Choose **Cait** or **Clark** at the bottom of the sidebar to try both perspectives. The preview starts with two sample posts and has its own database. Sarasota is prefilled for Cait. Use the slider icon on **Time & weather** to change the current person’s city. Clark can choose his own.

Opening `public/index.html` directly also takes you to the running local preview. Use the private Studio link for the shared workspace.

If the preview is closed, run this from the project folder with [Node.js 24 or later](https://nodejs.org/en/download), then reopen the local preview.

```sh
cd "/Users/caitkuentzel/Documents/ChatGPT/CK.Studio"
node server.mjs --preview
```

## Clark’s Mac setup

You’ll need the private Studio URL and your Studio password from Cait.

1. Install [Tailscale for macOS](https://tailscale.com/docs/install/mac). Open Tailscale, sign in with your account, and approve the VPN configuration prompt if macOS shows it. Accept Cait’s Tailscale invitation using that account. Open the Tailscale menu bar icon and confirm it shows **Connected**.
2. Open the private Studio link from Cait in **Safari**. Enter **Clark** as the username and use the Studio password Cait shared with you. Your Tailscale sign-in and your Studio sign-in are separate.
3. On macOS Sonoma 14 or later, choose **File → Add to Dock** in Safari. Name it **CK Studio**, then click **Add**. Reopen it from the Dock and sign in again if Safari asks. On an older Mac, bookmark the link with **Command-D**. [Apple’s Safari web app guide](https://support.apple.com/en-us/104996)
4. In CK Studio, find **Time & weather → Set city**, search for your city, and select the right match. Post a quick test note so Cait can reply from her Mac.

Clark only needs Tailscale and a browser. Keep Tailscale connected when opening Studio. The host Mac must be awake, online, and running Studio.

## Cait’s host setup for the shared board

1. On Cait’s Mac, open Terminal. Install [Node.js 24 or later](https://nodejs.org/en/download) and run the commands below.

   ```sh
   cd "/Users/caitkuentzel/Documents/ChatGPT/CK.Studio"
   umask 077
   touch .env
   chmod 600 .env
   open -e .env
   ```

   Add two different passwords of at least 16 characters. For these lines, passwords generated with letters and numbers are easy to paste without escaping. Save the file.

   ```dotenv
   STUDIO_CAIT_PASSWORD=replace_with_Caits_unique_password
   STUDIO_CLARK_PASSWORD=replace_with_Clarks_unique_password
   ```

   Start the shared board on port 4181. Leave this Terminal process running and keep the host Mac plugged in with the lid open. Repeat the start command after a restart.

   ```sh
   caffeinate -i node --env-file=.env server.mjs
   ```

2. Connect Tailscale on Cait’s Mac and confirm its Serve configuration. The first command shows any services already using this host’s default HTTPS port. If that port is in use, use the alternate command farther below to keep the existing service in place.

   ```sh
   tailscale serve status
   tailscale serve --bg 4181
   ```

   If the default HTTPS port already hosts an app, use `tailscale serve --bg --https=8443 4181`. Use the exact URL printed by Tailscale, including the port, and confirm Clark’s account can reach that port under the tailnet policy. If Tailscale prompts to enable HTTPS, follow its link and rerun the command. [Tailscale Serve reference](https://tailscale.com/docs/reference/tailscale-cli/serve)

3. If Clark already has access to this host through your tailnet, send him the Studio URL. If Clark uses a separate tailnet, use **Machines → … → Share** on the host Mac’s row in the Tailscale admin console to create a device invitation for him. Check that Clark has access under your Tailscale policy. Use a private channel to give him the invitation, the exact Serve URL, and his Studio password. [Tailscale device sharing](https://tailscale.com/docs/features/sharing)
4. Open the Serve URL on each Mac and sign in using your own Studio username and password. A post from Clark should appear on Cait’s board within a few seconds. The shared workspace starts empty. The preview remains available at port 4180.

On Cait’s Mac, the live copy runs from `~/Library/Application Support/CK Studio` as a LaunchAgent named `com.caitkuentzel.ck-studio`. It starts at login and restarts the server if it exits. To update it, run these commands from the project repository after committing the code to deploy.

```sh
git archive HEAD | tar -x -C "$HOME/Library/Application Support/CK Studio"
launchctl kickstart -k "gui/$(id -u)/com.caitkuentzel.ck-studio"
```

The live copy’s `data` directory holds its database and the logs `host.log` and `host-errors.log`. Back up this directory for the live board.

## Weekend test

Have one person post a note and a photo, then have the other reply from their own Mac. Swap a song via **Music board** and verify that **Mark listened** updates for the sender. To report a bug, add a post with what you clicked, what you expected, what happened, and which Mac and browser you used.

## Storage

Studio keeps posts, replies, pins, tracks, listening status, city settings, and uploaded photos in a SQLite database on the host Mac. Back up by stopping Studio, then copying the entire `data` directory. Live weather and city search use [Open-Meteo](https://open-meteo.com/). The host sends weather coordinates and city searches to Open-Meteo.

## Studio artwork

The built-in image generation tool created `public/tokyo-night.jpg` using the prompt below.

> Use case: photorealistic-natural. Asset type: custom wide dashboard hero for an original neon techno music studio. Photoreal architectural night scene inspired by Shibuya Scramble Crossing in Tokyo, viewed from several floors up, unmistakable diagonal pedestrian stripes and tightly packed Japanese commercial facades. Bright electric cyan light, hot magenta billboards, violet haze, and puddles reflecting the signage after rain. The city, crossing, and street nightlife are the subject, with three clearly recognizable compact four-rotor camera drones hovering above the crossing at different distances; the nearest quadcopter is visible against the light in the upper-right third. Dynamic long-exposure street photography with a few anonymous small pedestrians, traffic light trails, and moody cool-blue shadows, like the cover of an underground techno single. Concentrate the brightest lights and drones in the right 60 percent, leave darker building silhouettes on the left for live website title overlay, and keep the drones and crossing near the vertical center so they survive a very wide banner crop. Architectural photo realism, not an illustration. No title or floating graphics, no legible brand logos, no watermarks.

The built-in image generation tool created `public/boardwalk.jpg` using the prompt below.

> Use case: photorealistic-natural. Asset type: sample inspiration photo in Cait and Clark’s personal shared studio board. Horizontal editorial 35 mm film photograph looking down a narrow weathered wooden boardwalk through golden sea oats toward gentle blue-green ocean and pale sky on a Gulf Coast beach in warm late-afternoon light. Soft coastal colors, natural composition, quiet candid mood. Keep the horizon and boardwalk visible in a wide center crop. No people, text, logos, borders, or watermark.

## Pronunciation recordings

[Fukujinzuke](https://commons.wikimedia.org/wiki/User:Fukujinzuke) recorded the Japanese pronunciations through Lingua Libre. The recordings are distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and were converted from WAV to AAC for playback. The Japanese word card links to each original recording on Wikimedia Commons. The source page IDs are also listed in [the word catalog](public/japanese-words.js).
