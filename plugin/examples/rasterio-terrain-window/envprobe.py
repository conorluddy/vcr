"""Where does Rasterio put 9 W 53 N in UTM 29N? Run under other installs' variables."""

import warnings

warnings.simplefilter("ignore")
import rasterio.warp  # noqa: E402

try:
    x, y = rasterio.warp.transform("EPSG:4326", "EPSG:32629", [-9.0], [53.0])
    print(f"{x[0]:.0f} {y[0]:.0f}")
except Exception as error:  # noqa: BLE001 - the class is the observation
    print(type(error).__name__)
