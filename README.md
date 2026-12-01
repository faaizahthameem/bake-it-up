# BakeItUp

BakeItUp is a browser baking game where your hands are the controller. Use your webcam to pinch and grab ingredients, drag them into a bowl, and whisk by moving your hand in circles. You can also play with a mouse or touchscreen.

## How to Play

Start with a Classic Vanilla Sponge or type in a dessert you want to try. Gemini checks whether the virtual kitchen can make it and turns your request into a playable recipe. If it can’t, Chef Bun suggests another bake.

Shop for ingredients, weigh and prep them, then whisk batter or roll and fold pastry dough before baking. Chef Bun explains the science as you go, like why croissant dough needs cold butter. Earn up to three stars per stage, then decorate your finished bake and save it as a PNG.

## Multiplayer Bake-Off

Invite up to three friends with a room code or link. Everyone bakes the same recipe, and the first player to finish the oven stage wins. After the race, share your decorated desserts in the results gallery or start a rematch.

## Tech Stack

We built the game in TypeScript with Vite and use Canvas 2D to draw the kitchen, ingredients, and animations. MediaPipe Hand Landmarker tracks hand positions through the webcam, and our gesture logic turns those positions into grabs, drags, and circular whisking motions. Webcam video stays in the browser.

Google Gemini generates the ingredient quantities and oven settings for custom recipes. In production, a Vercel serverless function calls Gemini and keeps the API key on the server.

PeerJS and WebRTC sync race progress across devices. When players can’t connect directly, a Vercel function relays updates and stores room data temporarily in Upstash Redis.

