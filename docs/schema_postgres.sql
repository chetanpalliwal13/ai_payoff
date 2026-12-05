BEGIN;

CREATE TABLE alembic_version (
    version_num VARCHAR(32) NOT NULL, 
    CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num)
);

-- Running upgrade  -> 0001

CREATE TABLE audit_log (
    id SERIAL NOT NULL, 
    at TIMESTAMP WITH TIME ZONE NOT NULL, 
    event VARCHAR(80) NOT NULL, 
    detail JSON NOT NULL, 
    PRIMARY KEY (id)
);

CREATE INDEX ix_audit_log_at ON audit_log (at);

CREATE INDEX ix_audit_log_event ON audit_log (event);

CREATE TABLE historical_bars (
    id SERIAL NOT NULL, 
    symbol VARCHAR(40) NOT NULL, 
    date DATE NOT NULL, 
    open FLOAT NOT NULL, 
    high FLOAT NOT NULL, 
    low FLOAT NOT NULL, 
    close FLOAT NOT NULL, 
    source VARCHAR(200) NOT NULL, 
    PRIMARY KEY (id), 
    CONSTRAINT uq_bar_symbol_date UNIQUE (symbol, date)
);

CREATE INDEX ix_historical_bars_date ON historical_bars (date);

CREATE INDEX ix_historical_bars_symbol ON historical_bars (symbol);

CREATE TABLE saved_strategies (
    id SERIAL NOT NULL, 
    name VARCHAR(200) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    reference_spot FLOAT NOT NULL, 
    data_source VARCHAR(40) NOT NULL, 
    payload JSON NOT NULL, 
    analysis JSON NOT NULL, 
    notes TEXT, 
    PRIMARY KEY (id)
);

CREATE TABLE settings (
    key VARCHAR(80) NOT NULL, 
    value JSON NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (key)
);

INSERT INTO alembic_version (version_num) VALUES ('0001') RETURNING alembic_version.version_num;

COMMIT;

