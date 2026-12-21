CREATE TABLE daily_income (
    id UUID PRIMARY KEY, user_id UUID NOT NULL, shop_id UUID NOT NULL, client_id UUID NOT NULL,
    source_id VARCHAR(64) NOT NULL, amount_paise BIGINT NOT NULL CHECK(amount_paise > 0),
    note VARCHAR(500), customer_name VARCHAR(200), occurred_at TIMESTAMP WITH TIME ZONE NOT NULL,
    added_by UUID NOT NULL, created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL, edited_at TIMESTAMP WITH TIME ZONE,
    deleted_at TIMESTAMP WITH TIME ZONE, void_reason VARCHAR(200),
    UNIQUE(user_id,client_id), UNIQUE(shop_id,client_id)
);
CREATE INDEX idx_income_user_time ON daily_income(user_id,occurred_at);
CREATE INDEX idx_income_staff_time ON daily_income(added_by,occurred_at);
CREATE INDEX idx_income_user_source_time ON daily_income(user_id,source_id,occurred_at);
CREATE INDEX idx_income_shop_time ON daily_income(shop_id,occurred_at,id);
CREATE INDEX idx_income_shop_source_time ON daily_income(shop_id,source_id,occurred_at);
CREATE TABLE income_sources (
    id UUID PRIMARY KEY, user_id UUID NOT NULL, shop_id UUID NOT NULL, client_id UUID NOT NULL,
    name VARCHAR(60) NOT NULL, icon VARCHAR(40) NOT NULL, color VARCHAR(7) NOT NULL,
    sort INTEGER NOT NULL, updated_at TIMESTAMP WITH TIME ZONE NOT NULL, deleted_at TIMESTAMP WITH TIME ZONE,
    UNIQUE(user_id,client_id), UNIQUE(shop_id,client_id)
);
