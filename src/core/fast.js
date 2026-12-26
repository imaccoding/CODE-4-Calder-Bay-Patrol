// Math.hypot of the browser takes any number of values and leaves a little rubbish behind at every call. It is asked for thousands of times a picture, always with two or three
const any = Math.hypot; Math.hypot = function (x, y, z) { const n = arguments.length; return n === 2 ? Math.sqrt(x * x + y * y) : n === 3 ? Math.sqrt(x * x + y * y + z * z) : any.apply(Math, arguments); };
