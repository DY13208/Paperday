FROM alpine:latest
RUN apk add --no-cache build-base cmake zlib-dev hfsprogs dmg2img unzip zip python3 bash p7zip
COPY rc.tar.gz dmg-src.tar.gz /tmp/
RUN cd /tmp && echo "dbe85cedd8ee4217b64e9a0e4c2aef92ab8bcaaa41f20bde99781ff02e600002  rc.tar.gz" | sha256sum -c - && echo "56fbdc48ec110966342f0ecddd6f8f89202f4143ed2a3336e42bbf88f940850c  dmg-src.tar.gz" | sha256sum -c - && tar xzf rc.tar.gz && cp apple-codesign-*/rcodesign /usr/local/bin/ && tar xzf dmg-src.tar.gz && cd libdmg-* && cmake -DCMAKE_POLICY_VERSION_MINIMUM=3.5 -DCMAKE_DISABLE_FIND_PACKAGE_OpenSSL=TRUE -DCMAKE_C_FLAGS="-O2 -fcommon -Wno-error=incompatible-pointer-types -Wno-error=implicit-function-declaration" . && make -j4 dmg-bin hfsplus && cp dmg/dmg hfs/hfsplus /usr/local/bin/
# A single HFS+ volume needs the full sector count in the UDIF trailer.
RUN cd /tmp/libdmg-* && sed -i 's@koly.fUDIFSectorCount = numSectors;@koly.fUDIFSectorCount = numSectors ? numSectors : fileLength / SECTOR_SIZE;@;s/whole disk (unknown partition : 0)/Paperday (Apple_HFS : 0)/' dmg/dmglib.c && make -j4 dmg-bin && cp dmg/dmg /usr/local/bin/
