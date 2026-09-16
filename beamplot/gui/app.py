import sys
try:
    from PySide6.QtWidgets import QApplication, QMainWindow, QLabel, QVBoxLayout, QWidget
    HAS_GUI = True
except ImportError:
    HAS_GUI = False

class MainWindow(QMainWindow if HAS_GUI else object):
    def __init__(self):
        if not HAS_GUI:
            return
        super().__init__()
        self.setWindowTitle("BeamPlot - Geometric Beam Analyzer")
        self.resize(1024, 768)
        
        layout = QVBoxLayout()
        label = QLabel("Drag and drop a CSV/FITS file to begin beam analysis.")
        layout.addWidget(label)
        
        container = QWidget()
        container.setLayout(layout)
        self.setCentralWidget(container)

def run_app():
    if not HAS_GUI:
        print("PySide6 not installed. GUI unavailable.")
        return
    app = QApplication(sys.argv)
    window = MainWindow()
    window.show()
    sys.exit(app.exec())
