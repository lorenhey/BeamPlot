"""Interfaz gráfica de escritorio de BeamPlot (PySide6) / BeamPlot desktop GUI (PySide6)."""

import sys

try:
    from PySide6.QtWidgets import (
        QApplication,
        QHBoxLayout,
        QLabel,
        QMainWindow,
        QPushButton,
        QVBoxLayout,
        QWidget,
    )
    HAS_GUI = True
except ImportError:
    HAS_GUI = False

UI_STRINGS = {
    "es": {
        "title": "BeamPlot — Analizador geométrico de haz",
        "prompt": "Arrastre y suelte un archivo CSV/FITS para iniciar el análisis del patrón de haz.",
    },
    "en": {
        "title": "BeamPlot — Geometric Beam Analyzer",
        "prompt": "Drag and drop a CSV/FITS file to begin beam analysis.",
    },
}


class MainWindow(QMainWindow if HAS_GUI else object):
    def __init__(self, lang: str = "es"):
        if not HAS_GUI:
            return
        super().__init__()
        self.lang = "en" if lang == "en" else "es"
        self.resize(1024, 768)

        layout = QVBoxLayout()

        top_bar = QHBoxLayout()
        top_bar.addStretch()
        self.btn_es = QPushButton("ES")
        self.btn_en = QPushButton("EN")
        self.btn_es.clicked.connect(lambda: self.set_language("es"))
        self.btn_en.clicked.connect(lambda: self.set_language("en"))
        top_bar.addWidget(self.btn_es)
        top_bar.addWidget(self.btn_en)
        layout.addLayout(top_bar)

        self.label = QLabel()
        layout.addWidget(self.label)

        container = QWidget()
        container.setLayout(layout)
        self.setCentralWidget(container)
        self.set_language(self.lang)

    def set_language(self, lang: str):
        self.lang = "en" if lang == "en" else "es"
        strings = UI_STRINGS[self.lang]
        self.setWindowTitle(strings["title"])
        self.label.setText(strings["prompt"])


def run_app(lang: str = "es"):
    """Inicia la aplicación de escritorio / Launch the desktop GUI application."""
    if not HAS_GUI:
        print("PySide6 no está instalado; la GUI no está disponible. / PySide6 not installed; GUI unavailable.")
        return
    app = QApplication(sys.argv)
    window = MainWindow(lang=lang)
    window.show()
    sys.exit(app.exec())
