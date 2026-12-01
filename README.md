BakeItUp
Pinch an egg. Whisk with your hand. Race your friends to the oven.

BakeItUp is a browser baking game that turns your webcam into a controller. Move your hand to steer, pinch to grab ingredients, and make circles to whisk. You can also play with a mouse or touchscreen.
From grocery aisle to oven
Grab the ingredients on your shopping list, weigh them, then whisk batter or roll and fold pastry dough. Chef Bun explains the baking science as you go, including why keeping butter cold matters for croissants. Each stage earns up to three stars, and you can decorate your finished bake and save a photo.

Start with a Classic Vanilla Sponge or type in something you’ve been craving, like lemon cupcakes. Gemini checks what the kitchen can handle and turns your request into a playable recipe. If it’s out of reach, Chef Bun suggests another dessert.
Bake-Off
Invite up to three friends with a room code or link. Everyone bakes the same recipe, and the first person to finish the oven stage wins. Share your decorated desserts in the results gallery, then run it back with a rematch.
How we built it
- Hand tracking. MediaPipe gives us hand landmarks from the webcam. We use them to recognize pinches, drag ingredients, and measure the speed of circular whisking motions. Video stays in the browser.
- Game engine. We built the game loop, collision detection, and stage logic in TypeScript. Canvas 2D draws the kitchen and animations, while Vite runs the project locally and builds it for deployment.
- Custom recipes. Gemini generates ingredient amounts and oven settings that the game can use. A Vercel function handles recipe requests and keeps the API key server-side.
- Multiplayer. PeerJS and WebRTC sync race progress across devices. When players can’t connect directly, a Vercel function relays updates using Upstash Redis.
