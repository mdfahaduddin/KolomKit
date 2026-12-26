#!/bin/bash
# Runs the device test: run.sh <device> <log file>
# Flutter's tool sometimes does not connect to an app that has started, and then waits forever before any test runs.
# Only that is tried again. A test that fails, or gets stuck itself, fails at once.
device=$1
log=$2
limit=${LIMIT:-900}
for attempt in 1 2 3; do
  perl -e 'alarm shift; exec @ARGV' "$limit" flutter test integration_test -d "$device" -v > "$log" 2>&1
  code=$?
  [ $code = 0 ] && exit 0
  # 142 is the time limit.
  { [ $code = 142 ] && ! grep -q 'KOLOMKIT TEST BEGINS' "$log"; } || exit 1
  echo "::notice title=Device test::Attempt $attempt did not connect to the app"
done
exit 1
