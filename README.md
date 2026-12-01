BakeItUp
BakeItUp is a cozy browser game where you shop for ingredients, mix batter or fold pastry dough, and bake your creation. Play with a mouse, touchscreen, or webcam. With hand controls, move your hand to steer and pinch to grab. Chef Bun guides you through each step and explains the science behind it.
How to play
Start with a Classic Vanilla Sponge or type in a dessert for Gemini to turn into a playable recipe. If the kitchen can’t make it, Chef Bun suggests something else.
1. Shop. Find the ingredients on your list and add them to your cart.
2. Prep. Weigh ingredients and add them in order.
3. Mix or laminate. Whisk and fold batter, or roll and fold chilled pastry dough.
4. Bake. Set the oven temperature and take your dessert out when it’s ready.
Earn up to three stars per stage. After baking, add frosting and toppings, then save a PNG of your creation.
Bake-Off
Race with 2–4 players using a room code or invite link. The host picks the recipe, and players place in the order they finish baking. Afterward, share photos in the results gallery or start a rematch.
Tech Stack
- TypeScript, Vite, and Canvas 2D power the game loop and draw the kitchen, ingredients, and animations. The menus and controls use HTML and CSS.
- MediaPipe Hand Landmarker tracks your hands through the webcam. Custom gesture logic turns pinches into grabs and circular hand movements into whisking. Camera video stays in your browser.
- Google Gemini checks whether the kitchen can make your requested dessert and generates the ingredients, quantities, and oven settings for a playable recipe. A Vercel serverless function keeps the API key on the server.
- PeerJS and WebRTC sync race progress between players. If a direct connection fails, a Vercel function relays updates and stores room data temporarily in Upstash Redis.
