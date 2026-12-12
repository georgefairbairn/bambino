// A unique Clerk test identity per run. "+clerk_test" addresses only work on
// Clerk development instances and always verify with the code 424242.
var stamp = new Date().getTime() + '-' + Math.floor(Math.random() * 100000);
output.email = 'e2e-' + stamp + '+clerk_test@example.com';
output.password = 'Bambino-e2e-' + stamp + '-Swipe!';
// The same address as a regex, to check the field holds exactly what was typed.
output.emailPattern = output.email.replace(/[.+]/g, '\\$&');
