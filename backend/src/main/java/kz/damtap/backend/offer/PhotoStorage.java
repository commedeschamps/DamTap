package kz.damtap.backend.offer;

import java.io.IOException;

interface PhotoStorage {
  void put(String key, byte[] jpeg) throws IOException;

  byte[] read(String key) throws IOException;

  void delete(String key) throws IOException;
}
