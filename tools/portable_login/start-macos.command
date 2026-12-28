#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v python3 >/dev/null 2>&1; then
    echo "Install Python 3 from https://www.python.org/downloads/ and start this file again."
    read -r answer
    exit 1
fi
python3 tools/login_portable.py
result=$?
if [ "$result" -ne 0 ]; then
    printf '\nPress Enter to close. '
    read -r answer
fi
exit "$result"
