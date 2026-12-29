set -eu
cd "$(dirname "$0")"
.venv/bin/python -m PyInstaller --noconfirm --onedir --name docflow-engine --exclude-module numpy --exclude-module tkinter --exclude-module matplotlib --exclude-module PIL.ImageQt --exclude-module pytest --paths engine engine/service.py >/tmp/df-compile.log 2>&1
