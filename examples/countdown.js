function double(amount) {
  return amount * 2;
}

let count = 3;
while (count > 0) {
  console.log(double(count));
  count = count - 1;
}

if (count === 0) {
  console.log("Lift off");
} else {
  console.log("Still counting");
}
