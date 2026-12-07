package qualityfixtures;

@org.springframework.web.bind.annotation.RestController
public final class PersistenceController {
  private final jakarta.persistence.EntityManager entityManager;

  public PersistenceController(jakarta.persistence.EntityManager entityManager) {
    this.entityManager = entityManager;
  }

  public Object read() {
    return entityManager.find(Object.class, 1);
  }
}
