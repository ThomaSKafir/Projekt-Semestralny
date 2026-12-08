-- Etap IV: zmiana terminu i anulowanie z powodem
USE yappatoilet;

ALTER TABLE orders
    ADD COLUMN reschedule_count TINYINT NOT NULL DEFAULT 0
        COMMENT 'ile razy zmieniono termin (limit w serwerze)' AFTER confirm_token,
    ADD COLUMN cancel_reason VARCHAR(200) NULL AFTER reschedule_count,
    ADD COLUMN cancelled_at DATETIME NULL AFTER cancel_reason;
